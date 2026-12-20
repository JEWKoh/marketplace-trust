#!/usr/bin/env node
// Checks the workflow files and scripts of the repository.
// NF-AUT-03: nothing merges a pull request, pushes to main or force pushes.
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

/** files: [{ path, text }] */
export function checkNoMergeOrPush(files) {
  const failures = [];
  for (const file of files) {
    const text = withoutComments(file.text);
    for (const [pattern, label] of MERGE_OR_PUSH) {
      if (pattern.test(text)) failures.push({ file: file.path, rule: "NF-AUT-03", message: `Found ${label}` });
    }
  }
  return { ok: failures.length === 0, failures };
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
  const result = checkNoMergeOrPush(collectWorkflowFiles(root));
  for (const f of result.failures) console.log(`FAIL ${f.file}: ${f.message}`);
  if (!result.ok) process.exit(1);
  console.log("workflows and scripts never merge or push");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
