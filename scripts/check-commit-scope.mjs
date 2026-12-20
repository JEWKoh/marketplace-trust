#!/usr/bin/env node
// Fails when one commit changes files of two services (NF-PRC-01).
// Usage: node scripts/check-commit-scope.mjs <base>..<head>
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const SERVICES = ["web", "identity", "catalog", "community", "orders", "moderation", "trust"];

/** The service a path belongs to, or null for repository-level files (contracts, scripts, db, docs, tests). */
export function serviceOf(file) {
  const first = file.split("/")[0];
  return SERVICES.includes(first) ? first : null;
}

export function checkCommitRange(range, { cwd = process.cwd() } = {}) {
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" });
  const shas = git("rev-list", "--no-merges", range).split("\n").filter(Boolean);
  const failures = [];
  for (const sha of shas) {
    const files = git("diff-tree", "--no-commit-id", "--name-only", "-r", "--root", sha).split("\n").filter(Boolean);
    const services = [...new Set(files.map(serviceOf).filter(Boolean))].sort();
    if (services.length > 1) {
      const subject = git("log", "-1", "--format=%s", sha).trim();
      failures.push({ sha, subject, services });
    }
  }
  return { ok: failures.length === 0, failures, checked: shas.length };
}

function main() {
  const range = process.argv[2];
  if (!range) {
    console.error("Usage: node scripts/check-commit-scope.mjs <base>..<head>");
    process.exit(2);
  }
  const result = checkCommitRange(range);
  for (const f of result.failures) console.log(`FAIL ${f.sha.slice(0, 9)} changes ${f.services.join(" and ")}: ${f.subject}`);
  if (!result.ok) process.exit(1);
  console.log(`${result.checked} commits checked, one service per commit`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
