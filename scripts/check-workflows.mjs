#!/usr/bin/env node
// Checks the workflow files and scripts of the repository.
// NF-AUT-03: nothing merges a pull request, pushes to main or force pushes.
// NF-CI-01, NF-CI-02: pinned actions, read-only permissions, no secrets, no deploy, the four jobs.
// NF-SEC-16: no automatic fix or upgrade, and an audit step for every package.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const MERGE_OR_PUSH = [
  [/\bgh\s+pr\s+merge\b/, "gh pr merge"],
  [/\bgit\s+merge\b/, "git merge"],
  [/\bgit\s+push\b/, "git push"],
  [/--force(?:-with-lease)?\b/, "force option"],
  [/\bgh\s+api\b[^\n]*\/merge\b/, "merge through the API"],
  [/\bpulls\/[^\s/]*\/merge\b/, "merge through the API"],
  [/\b(?:enable-)?auto-?merge\b/i, "auto-merge"],
  [/\bmerge_method\b/, "merge through the API"],
];

function withoutComments(text) {
  return text
    .split("\n")
    .filter((line) => !/^\s*(#|\/\/)/.test(line))
    .join("\n");
}

// D-70, D-104: the write exceptions are a table of exact (file, job) pairs. In such a job, and only there, the job may run
// exactly `git push origin "$BRANCH"` and hold `contents: write` at job level. Nothing else is allowed there or in any other file or job.
const WRITE_EXCEPTIONS = [
  { file: ".github/workflows/train.yml", job: "publish-models" },
  { file: ".github/workflows/e2e.yml", job: "commit-proof" },
];
const PUBLISH_PUSH = /^ +git push origin "\$BRANCH"[ \t]*$/m;
const PUBLISH_PERMISSION = /^ {4}permissions:\n {6}contents: write[ \t]*\n/m;

function withoutPublishException(file, text, exception) {
  let result = text;
  for (const { file: allowedFile, job } of WRITE_EXCEPTIONS) {
    if (file.path !== allowedFile) continue;
    const jobPattern = new RegExp(`^ {2}${job}:\\n(?:(?: {3,}\\S.*| *)\\n?)*`, "m");
    result = result.replace(jobPattern, (body) => body.replace(exception, ""));
  }
  return result;
}

/** files: [{ path, text }] */
export function checkNoMergeOrPush(files) {
  const failures = [];
  for (const file of files) {
    const text = withoutPublishException(file, withoutComments(file.text), PUBLISH_PUSH);
    for (const [pattern, label] of MERGE_OR_PUSH) {
      if (pattern.test(text)) failures.push({ file: file.path, rule: "NF-AUT-03", message: `Found ${label}` });
    }
  }
  return { ok: failures.length === 0, failures };
}

const result = (failures) => ({ ok: failures.length === 0, failures });
const isWorkflow = (file) => /\.ya?ml$/.test(file.path);
const codeLines = (text) => text.split("\n").filter((line) => !/^\s*#/.test(line));

// ---------------------------------------------------------------- Pins, permissions, secrets (NF-CI-01)

/** Every `uses:` is a full 40 character commit SHA, or a local action. */
export function checkActionsPinned(files) {
  const failures = [];
  for (const file of files.filter(isWorkflow)) {
    codeLines(file.text).forEach((line, index) => {
      const match = /^\s*(?:-\s*)?uses:\s*([^\s#]+)/.exec(line);
      if (!match) return;
      const reference = match[1].replace(/^["']|["']$/g, "");
      if (reference.startsWith("./")) return;
      if (!/^[^@\s]+@[0-9a-f]{40}$/.test(reference)) {
        failures.push({ file: file.path, rule: "NF-CI-01", message: `Action is not pinned to a commit SHA: ${reference}` });
      }
    });
  }
  return result(failures);
}

/** Top-level `permissions:` with `contents: read`, and no write permission anywhere. */
export function checkPermissions(files) {
  const failures = [];
  for (const file of files.filter(isWorkflow)) {
    const text = withoutPublishException(file, codeLines(file.text).join("\n"), PUBLISH_PERMISSION);
    const block = /^permissions:[ \t]*\n((?:[ \t]+\S.*\n?)+)/m.exec(text)?.[1] ?? "";
    if (!/^\s+contents:\s*read\s*$/m.test(block)) {
      failures.push({ file: file.path, rule: "NF-CI-01", message: "Top-level permissions must set contents: read" });
    }
    if (/:\s*write\b|write-all/.test(text)) {
      failures.push({ file: file.path, rule: "NF-CI-01", message: "A permission is set to write" });
    }
  }
  return result(failures);
}

/** No secrets context and nothing named deploy. */
export function checkNoSecretsOrDeploy(files) {
  const failures = [];
  for (const file of files.filter(isWorkflow)) {
    const text = codeLines(file.text).join("\n");
    if (/\$\{\{\s*secrets\./.test(text)) failures.push({ file: file.path, rule: "NF-CI-01", message: "Uses the secrets context" });
    if (/\bdeploy/i.test(text)) failures.push({ file: file.path, rule: "NF-CI-01", message: "Has a deploy step or job" });
  }
  return result(failures);
}

// ---------------------------------------------------------------- Jobs (NF-CI-02)

/** The job ids of a workflow: keys with two spaces of indent under `jobs:`. */
export function listJobs(text) {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => /^jobs:\s*$/.test(line));
  if (start === -1) return [];
  const jobs = [];
  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line) && !line.startsWith("#")) break;
    const match = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(line);
    if (match) jobs.push(match[1]);
  }
  return jobs;
}

export function checkPipelineJobs(text) {
  const jobs = listJobs(text);
  const failures = ["build", "test", "audit", "secret-scan"].filter((name) => !jobs.includes(name)).map((name) => `Missing job: ${name}`);
  return { ...result(failures), jobs };
}

// ---------------------------------------------------------------- No automatic fix, audit steps (NF-SEC-16)

const AUTO_FIX = [
  [/\bnpm\s+audit\s+fix\b/, "npm audit fix"],
  [/\bnpm\s+(?:update|upgrade|up)\b/, "npm update"],
  [/\bnpm\s+(?:install|i)\b[^\n]*@latest\b/, "npm install of @latest"],
  [/\bpip-audit\b[^\n]*--fix\b/, "pip-audit --fix"],
  [/\bpip3?\s+install\b[^\n]*(?:--upgrade|\s-U\b)/, "pip install --upgrade"],
  [/\b(?:dependabot|renovate)\b/i, "dependency bot"],
  [/\bnpm-check-updates\b|\bncu\s+-u\b/, "npm-check-updates"],
  [/\byarn\s+upgrade\b|\bpnpm\s+update\b/, "package upgrade"],
];

export function checkNoAutoFix(files) {
  const failures = [];
  for (const file of files) {
    if (/(^|\/)(dependabot|renovate)\.(ya?ml|json)$/i.test(file.path) || /(^|\/)\.renovaterc/.test(file.path)) {
      failures.push({ file: file.path, rule: "NF-SEC-16", message: "A dependency bot configuration exists" });
      continue;
    }
    const text = codeLines(file.text).join("\n");
    for (const [pattern, label] of AUTO_FIX) {
      if (pattern.test(text)) failures.push({ file: file.path, rule: "NF-SEC-16", message: `Found ${label}` });
    }
  }
  return result(failures);
}

const SERVICE_FOLDERS = ["web", "identity", "catalog", "community", "orders", "moderation"];

/** One npm audit for the root and every service folder with a package.json, one pip-audit per requirements file. */
export function requiredAuditTargets(root) {
  const targets = [];
  if (fs.existsSync(path.join(root, "package.json"))) targets.push({ type: "npm", dir: "." });
  for (const dir of SERVICE_FOLDERS) {
    if (fs.existsSync(path.join(root, dir, "package.json"))) targets.push({ type: "npm", dir });
  }
  for (const file of ["contracts/requirements.txt", "trust/requirements.txt"]) {
    if (fs.existsSync(path.join(root, file))) targets.push({ type: "pip", file });
  }
  return targets;
}

function splitSteps(text) {
  const lines = text.split("\n");
  const steps = [];
  let current = null;
  for (const line of lines) {
    const start = /^(\s*)- (?:name|uses|run|id|if|env|with|working-directory|shell):/.exec(line);
    const indent = (/^(\s*)\S/.exec(line)?.[1] ?? "").length;
    if (start && (current === null || start[1].length <= current.indent)) {
      current = { indent: start[1].length, lines: [line] };
      steps.push(current);
    } else if (current && line.trim() !== "" && indent <= current.indent && !line.startsWith(" ".repeat(current.indent + 1))) {
      current = null;
    } else if (current) {
      current.lines.push(line);
    }
  }
  return steps.map((step) => step.lines.join("\n"));
}

const HIDES_OUTPUT = /\/dev\/null|--silent|continue-on-error:\s*true|\|\|\s*true/;

/** targets: [{ type: "npm", dir } | { type: "pip", file }]. Each needs an audit step whose output stays in the log. */
export function checkAuditSteps(text, targets) {
  const failures = [];
  const steps = splitSteps(text);
  for (const target of targets) {
    const matching = steps.filter((step) => {
      if (target.type === "pip") return /\bpip-audit\b/.test(step) && step.includes(target.file);
      if (!/\bnpm\s+audit\b/.test(step)) return false;
      const directory = /working-directory:\s*(\S+)/.exec(step)?.[1] ?? /--prefix\s+(\S+)/.exec(step)?.[1] ?? ".";
      return directory === target.dir;
    });
    const label = target.type === "pip" ? target.file : target.dir;
    if (matching.length === 0) failures.push(`No ${target.type === "pip" ? "pip-audit" : "npm audit"} step for ${label}`);
    else if (matching.some((step) => HIDES_OUTPUT.test(step))) failures.push(`The audit step for ${label} hides its output or ignores its result`);
  }
  return result(failures);
}

function listFiles(dir, root, found) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) listFiles(full, root, found);
    else found.push({ path: path.relative(root, full).split(path.sep).join("/"), text: fs.readFileSync(full, "utf8") });
  }
}

/** The workflow files and the scripts of a repository, read from disk. */
export function collectWorkflowFiles(root) {
  const found = [];
  listFiles(path.join(root, ".github"), root, found);
  listFiles(path.join(root, "scripts"), root, found);
  return found.filter((f) => /\.(ya?ml|mjs|js|sh|json)$/.test(f.path) && f.path !== "scripts/check-workflows.mjs");
}

function main() {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  const all = collectWorkflowFiles(root);
  const workflows = all.filter((f) => f.path.startsWith(".github/workflows/"));
  const ci = workflows.find((f) => f.path === ".github/workflows/ci.yml");
  const checks = {
    "no merge or push": checkNoMergeOrPush(all),
    "pinned actions": checkActionsPinned(workflows),
    permissions: checkPermissions(workflows),
    "no secrets or deploy": checkNoSecretsOrDeploy(workflows),
    "no automatic fix": checkNoAutoFix(all),
    "ci jobs": ci ? checkPipelineJobs(ci.text) : result(workflows.length ? [] : ["No workflow files"]),
    "audit steps": ci ? checkAuditSteps(ci.text, requiredAuditTargets(root)) : result(["No .github/workflows/ci.yml"]),
  };
  let failed = false;
  for (const [name, check] of Object.entries(checks)) {
    console.log(`${check.ok ? "ok  " : "FAIL"} ${name}`);
    for (const failure of check.failures) console.log(`       ${typeof failure === "string" ? failure : `${failure.file}: ${failure.message}`}`);
    if (!check.ok) failed = true;
  }
  if (failed) process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
