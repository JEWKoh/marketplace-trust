#!/usr/bin/env node
// Secret scan (NF-SEC-09) and token rules (NF-ZT-07). Plain Node, no network.
// Usage: node scripts/secret-scan.mjs [folder]   (default: the repository root)
// The output names a file and a line and never prints the value that matched.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const result = (failures) => ({ ok: failures.length === 0, failures });

const PLACEHOLDER = /^(?:CHANGE_ME|\$|\{\{|%|<)/;
const REFERENCE = /^(?:process\.env|import\.meta\.env|os\.environ|env\.|config\.|settings\.)/i;

const RULES = [
  { rule: "private key", pattern: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY/ },
  { rule: "GitHub token", pattern: /\bgh[pousr]_[A-Za-z0-9]{36,}\b|\bgithub_pat_[A-Za-z0-9_]{22,}\b/ },
  { rule: "AWS access key", pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { rule: "Slack token", pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}/ },
  { rule: "npm token", pattern: /\bnpm_[A-Za-z0-9]{36}\b/ },
  { rule: "JSON web token", pattern: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/ },
];

const ASSIGNMENT = /\b[A-Za-z0-9_]*(?:TOKEN|SECRET|PASSWORD|PASSWD|API_?KEY|PRIVATE_KEY)[A-Za-z0-9_]*["']?\s*[:=]\s*["']?([A-Za-z0-9+/=_.@:~-]{20,})/i;
const CONNECTION_PASSWORD = /\b[a-z][a-z0-9+.-]*:\/\/[^:@\s/]+:([^@\s/]{16,})@/i;

function isPlaceholder(value) {
  return PLACEHOLDER.test(value) || REFERENCE.test(value);
}

/** Findings for one text: [{ rule, line }]. */
export function scanText(text) {
  const findings = [];
  text.split("\n").forEach((line, index) => {
    for (const { rule, pattern } of RULES) {
      if (pattern.test(line)) findings.push({ rule, line: index + 1 });
    }
    const assignment = ASSIGNMENT.exec(line);
    if (assignment && !isPlaceholder(assignment[1]) && /\d/.test(assignment[1]) && /[A-Za-z]/.test(assignment[1])) {
      findings.push({ rule: "secret assignment", line: index + 1 });
    }
    const connection = CONNECTION_PASSWORD.exec(line);
    if (connection && !isPlaceholder(connection[1])) findings.push({ rule: "password in a connection string", line: index + 1 });
  });
  return findings;
}

/** files: [{ path, text }] */
export function scanFiles(files) {
  const findings = [];
  for (const file of files) {
    for (const finding of scanText(file.text)) findings.push({ file: file.path, ...finding });
  }
  return { ok: findings.length === 0, findings };
}

// ---------------------------------------------------------------- .env.example (NF-ZT-07)

/** Every token, secret, password or key variable holds CHANGE_ME, and so does a password in a URL. */
export function checkEnvPlaceholders(text) {
  const failures = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) continue;
    const separator = line.indexOf("=");
    if (separator === -1) continue;
    const key = line.slice(0, separator);
    const value = line.slice(separator + 1);
    const secretKey = /TOKEN|SECRET|PASSWORD|API_?KEY|PRIVATE_KEY/.test(key);
    const urlPassword = /:\/\/[^:@\s/]+:([^@\s]*)@/.exec(value)?.[1];
    if ((secretKey && !value.startsWith("CHANGE_ME")) || (urlPassword !== undefined && !urlPassword.startsWith("CHANGE_ME"))) {
      failures.push({ key });
    }
  }
  return result(failures);
}

/** No NEXT_PUBLIC variable carries a token, secret, password or key. files: [{ path, text }] */
export function checkNoPublicTokenVariables(files) {
  const failures = [];
  for (const file of files) {
    if (/NEXT_PUBLIC_[A-Z0-9_]*(?:TOKEN|SECRET|PASSWORD|API_?KEY|PRIVATE)/.test(file.text)) {
      failures.push({ file: file.path, message: "A NEXT_PUBLIC variable names a token, secret, password or key" });
    }
  }
  return result(failures);
}

// ---------------------------------------------------------------- Repository run

const SKIP_DIRS = new Set([".git", "node_modules", ".venv", ".next", "dist", "coverage", "__pycache__", ".pytest_cache"]);
const SKIP_FILES = new Set(["package-lock.json"]);
const BINARY = /\.(png|jpe?g|gif|ico|webp|woff2?|ttf|pdf|zip|gz|parquet|bin|lockb)$/i;
const MAX_BYTES = 1024 * 1024;

function collect(root, dir = "", found = []) {
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const relative = dir === "" ? entry.name : `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) collect(root, relative, found);
    } else if (!SKIP_FILES.has(entry.name) && !BINARY.test(entry.name)) {
      const size = fs.statSync(path.join(root, relative)).size;
      if (size <= MAX_BYTES) found.push({ path: relative, text: fs.readFileSync(path.join(root, relative), "utf8") });
    }
  }
  return found;
}

function main() {
  const root = path.resolve(process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), ".."));
  const files = collect(root);
  let failed = false;
  const scan = scanFiles(files);
  for (const f of scan.findings) console.log(`FAIL ${f.rule} in ${f.file}:${f.line}`);
  if (!scan.ok) failed = true;
  const example = files.find((f) => f.path === ".env.example");
  if (example) {
    for (const f of checkEnvPlaceholders(example.text).failures) {
      console.log(`FAIL .env.example: ${f.key} is not a placeholder`);
      failed = true;
    }
  }
  const publicScope = files.filter((f) => f.path.startsWith("web/") || /^\.env/.test(path.basename(f.path)) || /(^|\/)next\.config\./.test(f.path));
  for (const f of checkNoPublicTokenVariables(publicScope).failures) {
    console.log(`FAIL ${f.file}: ${f.message}`);
    failed = true;
  }
  console.log(`${files.length} files scanned`);
  if (failed) process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
