#!/usr/bin/env node
// Licence audit, pin check and install-script check for npm packages (NF-LIC-01, NF-LIC-03).
// Usage: node scripts/licence-audit.mjs <package folder>...   (each folder holds package.json and package-lock.json)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export const ALLOWED = new Set([
  "MIT",
  "ISC",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "Apache-2.0",
  "0BSD",
  "BlueOak-1.0.0",
  "CC0-1.0",
  "Unlicense",
]);

function tokenize(expression) {
  const tokens = expression.match(/\(|\)|[A-Za-z0-9.+-]+/g) ?? [];
  if (tokens.join("").length !== expression.replace(/\s+/g, "").length) return null;
  return tokens;
}

/** Evaluates an SPDX expression. OR needs one allowed side, AND needs both. WITH and anything unparsable fail. */
export function evaluateLicence(expression) {
  if (typeof expression !== "string" || expression.trim() === "") return { ok: false, reason: "licence field missing" };
  if (/^SEE LICENSE IN\b/i.test(expression.trim())) return { ok: false, reason: "SEE LICENSE IN" };
  const tokens = tokenize(expression);
  if (!tokens) return { ok: false, reason: `unparsable licence expression: ${expression}` };
  let position = 0;
  const fail = (reason) => {
    throw new Error(reason);
  };
  const parseOr = () => {
    let value = parseAnd();
    while (tokens[position] === "OR") {
      position += 1;
      const right = parseAnd();
      value = value || right;
    }
    return value;
  };
  const parseAnd = () => {
    let value = parseAtom();
    while (tokens[position] === "AND") {
      position += 1;
      const right = parseAtom();
      value = value && right;
    }
    return value;
  };
  const parseAtom = () => {
    const token = tokens[position];
    if (token === undefined) fail("unexpected end of licence expression");
    if (token === "(") {
      position += 1;
      const value = parseOr();
      if (tokens[position] !== ")") fail("missing closing parenthesis");
      position += 1;
      return value;
    }
    if (["AND", "OR", "WITH", ")"].includes(token)) fail(`unexpected ${token}`);
    position += 1;
    if (tokens[position] === "WITH") fail("WITH is not accepted");
    return ALLOWED.has(token);
  };
  try {
    const value = parseOr();
    if (position !== tokens.length) fail(`unexpected ${tokens[position]}`);
    return value ? { ok: true } : { ok: false, reason: `licence not on the allowed list: ${expression}` };
  } catch (error) {
    return { ok: false, reason: `${error.message} (${expression})` };
  }
}

function globToRegExp(pattern) {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${escaped}$`);
}

function packageName(key) {
  const index = key.lastIndexOf("node_modules/");
  return index === -1 ? key : key.slice(index + "node_modules/".length);
}

/** Reads the exception table of DECISIONS.md section 3: [{ id, patterns }]. */
export function parseExceptions(decisionsMarkdown) {
  const start = decisionsMarkdown.indexOf("## 3. Licence exceptions");
  const end = decisionsMarkdown.indexOf("## 4. Package rules");
  if (start === -1 || end === -1) throw new Error("DECISIONS.md sections 3 and 4 not found");
  const exceptions = [];
  for (const line of decisionsMarkdown.slice(start, end).split("\n")) {
    const cells = line.split("|").slice(1, -1).map((c) => c.trim());
    if (cells.length < 2 || !/^X-\d+$/.test(cells[0])) continue;
    const names = [...cells[1].matchAll(/`([^`\s]+)`/g)].map((m) => m[1]);
    const patterns = [];
    for (const name of names) {
      patterns.push(name);
      if (/platform packages/.test(cells[1]) && !name.includes("*")) patterns.push(`${name}-*`);
    }
    exceptions.push({ id: cells[0], patterns });
  }
  return exceptions;
}

/** lock: parsed package-lock.json. options.exceptions: [{ id, patterns }]. */
export function auditLockfile(lock, { exceptions }) {
  const failures = [];
  const exceptionsUsed = [];
  for (const [key, entry] of Object.entries(lock.packages ?? {})) {
    if (key === "") continue;
    const name = packageName(key);
    const verdict = evaluateLicence(entry.license);
    if (verdict.ok) continue;
    const exception = exceptions.find((e) => e.patterns.some((p) => globToRegExp(p).test(name)));
    if (exception) {
      exceptionsUsed.push({ id: exception.id, name, license: entry.license });
    } else {
      failures.push({ name, version: entry.version, license: entry.license ?? null, reason: verdict.reason });
    }
  }
  return { ok: failures.length === 0, failures, exceptionsUsed };
}

/** Every dependency must be an exact version (no caret, tilde, range, tag or URL). */
export function checkPins(manifest) {
  const failures = [];
  for (const section of ["dependencies", "devDependencies", "optionalDependencies"]) {
    for (const [name, range] of Object.entries(manifest[section] ?? {})) {
      if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(range)) failures.push({ name, section, range });
    }
  }
  return { ok: failures.length === 0, failures };
}

/** allowed: { packageName: reason }. A package with an install script that is not listed fails. */
export function checkInstallScripts(lock, allowed) {
  const failures = [];
  for (const [key, entry] of Object.entries(lock.packages ?? {})) {
    if (key === "" || !entry.hasInstallScript) continue;
    const name = packageName(key);
    if (!Object.hasOwn(allowed, name)) failures.push({ name, version: entry.version });
  }
  return { ok: failures.length === 0, failures };
}

function main() {
  const folders = process.argv.slice(2);
  if (folders.length === 0) {
    console.error("Usage: node scripts/licence-audit.mjs <package folder>...");
    process.exit(2);
  }
  const exceptions = parseExceptions(fs.readFileSync(path.join(here, "..", "DECISIONS.md"), "utf8"));
  const allowedScripts = JSON.parse(fs.readFileSync(path.join(here, "install-scripts.json"), "utf8"));
  let failed = false;
  for (const folder of folders) {
    const manifest = JSON.parse(fs.readFileSync(path.join(folder, "package.json"), "utf8"));
    const lock = JSON.parse(fs.readFileSync(path.join(folder, "package-lock.json"), "utf8"));
    const pins = checkPins(manifest);
    const licences = auditLockfile(lock, { exceptions });
    const scripts = checkInstallScripts(lock, allowedScripts);
    for (const f of pins.failures) console.log(`FAIL ${folder}: ${f.name} in ${f.section} is not pinned (${f.range})`);
    for (const f of licences.failures) console.log(`FAIL ${folder}: ${f.name}@${f.version}: ${f.reason}`);
    for (const f of scripts.failures) console.log(`FAIL ${folder}: ${f.name}@${f.version} has an install script that is not listed`);
    for (const e of licences.exceptionsUsed) console.log(`exception ${e.id} used in ${folder}: ${e.name} (${e.license})`);
    const count = Object.keys(lock.packages ?? {}).length - 1;
    console.log(`${folder}: ${count} packages, ${pins.ok && licences.ok && scripts.ok ? "ok" : "FAILED"}`);
    if (!(pins.ok && licences.ok && scripts.ok)) failed = true;
  }
  if (failed) process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
