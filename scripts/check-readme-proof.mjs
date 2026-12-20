#!/usr/bin/env node
// Checks that the README proof section only quotes what exists (NF-DOC-01): every image file exists,
// every decimal or percentage number comes from docs/proof/metrics.json, and the README says
// "Proof: not added yet" until proof files exist.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

function proofSection(readme) {
  const match = /^## Proof\s*$/m.exec(readme);
  if (!match) return "";
  const rest = readme.slice(match.index + match[0].length);
  const next = /^## /m.exec(rest);
  return next ? rest.slice(0, next.index) : rest;
}

function metricValues(node, found = new Set()) {
  if (typeof node === "number") {
    found.add(String(node));
    found.add(String(Math.round(node * 1000) / 10));
  } else if (Array.isArray(node)) {
    node.forEach((child) => metricValues(child, found));
  } else if (node && typeof node === "object") {
    Object.values(node).forEach((child) => metricValues(child, found));
  } else if (typeof node === "string") {
    found.add(node);
  }
  return found;
}

/** readme: text. metrics: parsed metrics.json or null. fileExists: (repo relative path) => boolean. */
export function checkReadmeProof({ readme, metrics, fileExists }) {
  const failures = [];
  for (const match of readme.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)) {
    const target = match[1];
    if (/^https?:/.test(target)) continue;
    if (!fileExists(decodeURI(target.split("#")[0]))) failures.push(`Image does not exist: ${target}`);
  }
  const proof = proofSection(readme);
  const known = metrics ? metricValues(metrics) : new Set();
  const quoted = new Set();
  for (const match of proof.matchAll(/(?<![\w.])(\d+\.\d+|\d+(?:\.\d+)?%)(?![\w.]*\w)/g)) quoted.add(match[1]);
  for (const value of quoted) {
    const plain = value.endsWith("%") ? value.slice(0, -1) : value;
    const candidates = value.endsWith("%") ? [plain, String(Number(plain) / 100)] : [plain];
    if (!candidates.some((c) => known.has(c))) failures.push(`Number ${value} is not in docs/proof/metrics.json`);
  }
  const hasProofFiles = metrics !== null;
  if (!hasProofFiles && !/Proof: not added yet/.test(readme)) {
    failures.push('The README must say "Proof: not added yet" while docs/proof/metrics.json does not exist');
  }
  return { ok: failures.length === 0, failures };
}

function main() {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  const metricsPath = path.join(root, "docs", "proof", "metrics.json");
  const result = checkReadmeProof({
    readme: fs.readFileSync(path.join(root, "README.md"), "utf8"),
    metrics: fs.existsSync(metricsPath) ? JSON.parse(fs.readFileSync(metricsPath, "utf8")) : null,
    fileExists: (relative) => fs.existsSync(path.join(root, relative)),
  });
  for (const failure of result.failures) console.log(`FAIL ${failure}`);
  if (!result.ok) process.exit(1);
  console.log("README proof check ok");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
