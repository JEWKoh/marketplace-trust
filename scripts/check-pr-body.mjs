#!/usr/bin/env node
// Checks a pull request description (NF-AUT-02): at most 10 lines, a "Noticed, not changed" line
// and a "Skipped" line. Usage: node scripts/check-pr-body.mjs <file>
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const MAX_LINES = 10;

export function checkPrBody(text) {
  const lines = text.replace(/\r\n/g, "\n").replace(/\n+$/, "").split("\n");
  const failures = [];
  if (lines.length > MAX_LINES) failures.push(`The description has ${lines.length} lines, at most ${MAX_LINES} are allowed`);
  if (!lines.some((line) => /^\s*(?:[-*]\s*)?Noticed, not changed\s*:/i.test(line))) {
    failures.push('The description has no "Noticed, not changed:" line');
  }
  if (!lines.some((line) => /^\s*(?:[-*]\s*)?Skipped\s*:/i.test(line))) {
    failures.push('The description has no "Skipped:" line (write "Skipped: nothing." when nothing was skipped)');
  }
  return { ok: failures.length === 0, failures };
}

function main() {
  const file = process.argv[2];
  if (!file) {
    console.error("Usage: node scripts/check-pr-body.mjs <file>");
    process.exit(2);
  }
  const result = checkPrBody(fs.readFileSync(file, "utf8"));
  for (const failure of result.failures) console.log(`FAIL ${failure}`);
  if (!result.ok) process.exit(1);
  console.log("pull request description ok");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
