#!/usr/bin/env node
// Checks that the README proof section only quotes what exists (NF-DOC-01): every image file exists,
// every decimal or percentage number comes from docs/proof/metrics.json, and the README says
// "Proof: not added yet" until proof files exist. NF-DOC-04: a fraud figure or image is captioned synthetic.
// NF-DOC-05: the 12 step names of the e2e run match SPEC.md section 23 in order, and the README links that section.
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

/** The rows of the step table in SPEC.md section 23 as { step, what }. */
export function specSteps(spec) {
  const start = /^## 23\. Proof script\s*$/m.exec(spec);
  if (!start) return [];
  const rest = spec.slice(start.index + start[0].length);
  const next = /^## /m.exec(rest);
  const section = next ? rest.slice(0, next.index) : rest;
  return [...section.matchAll(/^\|\s*(\d+)\s*\|\s*(.+?)\s*\|\s*[^|]+?\s*\|\s*$/gm)].map((m) => ({ step: Number(m[1]), what: m[2] }));
}

/** spec: text of SPEC.md. steps: [{ step, name, what }] from tests/e2e/proof-steps.json. */
export function checkProofSteps({ spec, steps }) {
  const failures = [];
  const expected = specSteps(spec);
  if (expected.length !== 12) failures.push(`SPEC.md section 23 has ${expected.length} steps, not 12`);
  if (!Array.isArray(steps) || steps.length !== 12) failures.push(`The e2e steps file has ${Array.isArray(steps) ? steps.length : 0} steps, not 12`);
  const list = Array.isArray(steps) ? steps : [];
  expected.forEach((row, index) => {
    const found = list[index];
    if (!found) return;
    if (found.step !== row.step) failures.push(`Step ${row.step} is in position ${index + 1} of the e2e steps file as step ${found.step}`);
    else if (found.what !== row.what) failures.push(`Step ${row.step} text differs from SPEC.md section 23`);
    const prefix = String(row.step).padStart(2, "0");
    if (typeof found.name !== "string" || !new RegExp(`^${prefix}-[a-z0-9]+(?:-[a-z0-9]+)*$`).test(found.name)) {
      failures.push(`Step ${row.step} needs a screenshot name that starts with ${prefix}-`);
    }
  });
  const names = list.map((entry) => entry?.name);
  if (new Set(names).size !== names.length) failures.push("Two steps share a screenshot name");
  return { ok: failures.length === 0, failures };
}

/** A line of the Proof section with a fraud figure or image must say synthetic (NF-DOC-04). */
function fraudCaptionFailures(proof) {
  const failures = [];
  for (const line of proof.split("\n")) {
    if (!/fraud/i.test(line) || /synthetic/i.test(line)) continue;
    if (/!\[[^\]]*\]\(/.test(line) || /(?<![\w.])(\d+\.\d+|\d+(?:\.\d+)?%)(?![\w.]*\w)/.test(line)) {
      failures.push(`A fraud figure or image must be captioned synthetic: ${line.trim().slice(0, 80)}`);
    }
  }
  return failures;
}

/**
 * readme: text. metrics: parsed metrics.json or null. fileExists: (repo relative path) => boolean.
 * spec and steps (optional): SPEC.md text and the e2e steps file, which add the proof script checks.
 * @param {{ readme: string, metrics: any, fileExists: (path: string) => boolean, spec?: string, steps?: any }} input
 */
export function checkReadmeProof({ readme, metrics, fileExists, spec, steps }) {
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
  failures.push(...fraudCaptionFailures(proof));
  if (spec !== undefined) {
    failures.push(...checkProofSteps({ spec, steps }).failures);
    if (!/\]\((?:\.\/)?SPEC\.md#23-proof-script\)/.test(readme)) failures.push("The README must link SPEC.md section 23 (Proof script)");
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
    spec: fs.readFileSync(path.join(root, "SPEC.md"), "utf8"),
    steps: JSON.parse(fs.readFileSync(path.join(root, "tests", "e2e", "proof-steps.json"), "utf8")),
  });
  for (const failure of result.failures) console.log(`FAIL ${failure}`);
  if (!result.ok) process.exit(1);
  console.log("README proof check ok");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
