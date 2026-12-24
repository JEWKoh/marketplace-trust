#!/usr/bin/env node
// Checks that the README proof section ("Tests and proof", or "Proof") only quotes what exists (NF-DOC-01): every image file exists,
// every decimal or percentage number comes from docs/proof/metrics.json, and the README says
// "Proof: not added yet" until proof files exist. NF-DOC-04: a fraud figure or image is captioned synthetic.
// K-9.5.3: the same checks run on docs/PROOF.md and docs/LIMITATIONS.md (every image exists, every decimal or percentage
// number is in metrics.json or in another file of the repository) and on the README "Known limitations" section.
// K-9.5.7: the same checks run on docs/ARCHITECTURE.md, docs/RUN-LOCALLY.md and docs/TESTING.md,
// the README section "Honest limits" is checked like "Known limitations", and every relative link of README.md and docs/*.md
// must point to a file and, with a #heading, to a heading that exists.
// README standard: the README is 120 lines or fewer and follows the section list in README_SECTIONS (see checkReadmeStructure).
// The shape checks run when the option structure is true. Each section has at most 12 lines that are not blank and not inside a
// code block, so a diagram or a tree does not count against the 12. A Status line that claims a test run links that run.
// NF-DOC-05: the 12 step names of the e2e run match SPEC.md section 23 in order, and the README links that section.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

function proofSection(readme) {
  const match = /^## (?:Tests and proof|Proof)\s*$/m.exec(readme);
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

export const README_MAX_LINES = 120;
export const SECTION_MAX_LINES = 12;

/** The README headings in order. required: the section must be present. alias: another accepted name. */
export const README_SECTIONS = [
  { name: "Contents", required: true },
  { name: "About", required: true },
  { name: "Features", required: true },
  { name: "Tech stack", required: true },
  { name: "Architecture", required: false },
  { name: "Project structure", required: true },
  { name: "Getting started", required: true },
  { name: "Tests and proof", required: true },
  { name: "Security", required: false },
  { name: "Known limitations", required: true, alias: "Honest limits" },
  { name: "What's next", required: false },
  { name: "License", required: true },
  { name: "Acknowledgements", required: false },
  { name: "Author", required: true },
];

/** Words that claim a result. A Status line with one of them must link a run of this repository. */
const STATUS_CLAIM_WORDS = /\b(?:passed|passing|green|tested|ran|proof|proven|verified|works|working|complete|built)\b/i;
const STATUS_RUN_LINK = /https:\/\/github\.com\/JEWKoh\/marketplace-trust\/actions\/runs\/\d+/;

const BANNED_PHRASES = ["did not open that site", "The author opened"];


/** Number of lines of a text, not counting trailing blank lines. */
export function lineCount(text) {
  return text.replace(/\n+$/, "").split("\n").length;
}

/** The GitHub anchor of a heading: lower case, punctuation removed, spaces become hyphens. */
export function slug(heading) {
  return heading.trim().toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, "").replace(/\s/g, "-");
}

/**
 * Every relative link [text](target) of the pages must point to a file that exists and, with #anchor, to a heading of that file.
 * pages: [{ path, text }] (repo relative). read: (repo relative path) => text or null (null when the file does not exist).
 */
export function checkRelativeLinks({ pages, read }) {
  const failures = [];
  for (const page of pages) {
    const dir = path.posix.dirname(page.path);
    const body = page.text.replace(/```[\s\S]*?```/g, "");
    for (const match of body.matchAll(/(?<!!)\[[^\]]*\]\(([^)\s]+)\)/g)) {
      const target = match[1];
      if (/^[a-z][a-z0-9+.-]*:/i.test(target)) continue;
      const [file, anchor] = target.split("#");
      const resolved = file === "" ? page.path : path.posix.normalize(path.posix.join(dir, decodeURI(file)));
      const text = read(resolved);
      if (text === null) {
        failures.push(`${page.path}: link target does not exist: ${target}`);
      } else if (anchor && resolved.endsWith(".md")) {
        const slugs = new Set([...text.replace(/```[\s\S]*?```/g, "").matchAll(/^#{1,6}\s+(.+?)\s*$/gm)].map((m) => slug(m[1].replace(/[`*]/g, ""))));
        if (!slugs.has(anchor)) failures.push(`${page.path}: heading does not exist: ${target}`);
      }
    }
  }
  return { ok: failures.length === 0, failures };
}

const NUMBER = /(?<![\w.])(\d+\.\d+|\d+(?:\.\d+)?%)(?![\w.]*\w)/g;

/** Decimal and percentage numbers of a text. A version such as "WCAG 2.2" is not a measured number. */
function quotedNumbers(text) {
  return new Set([...text.replace(/WCAG \d+(?:\.\d+)?/g, "WCAG").matchAll(NUMBER)].map((m) => m[1]));
}

/** True when the number is in metrics.json or is written as a whole number token in one of the other repository files. */
function numberIsKnown(value, known, sources) {
  const plain = value.endsWith("%") ? value.slice(0, -1) : value;
  const candidates = value.endsWith("%") ? [plain, String(Number(plain) / 100)] : [plain];
  if (candidates.some((c) => known.has(c) || [...known].some((k) => k !== "" && Number(k) === Number(c) && /^[\d.]+$/.test(k)))) return true;
  return candidates.some((c) => sources.some((text) => new RegExp(`(?<![\\w.])${c.replace(/\./g, "\\.")}(?![\\w]|\\.\\d)`).test(text)));
}

/** The text of a Markdown section that starts at the heading, up to the next "## " heading. */
function sectionOf(text, heading) {
  const match = new RegExp(`^## ${heading}\\s*$`, "m").exec(text);
  if (!match) return "";
  const rest = text.slice(match.index + match[0].length);
  const next = /^## /m.exec(rest);
  return next ? rest.slice(0, next.index) : rest;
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

/** The lines of a text outside ``` code blocks. */
function outsideCode(text) {
  let inside = false;
  const kept = [];
  for (const line of text.split("\n")) {
    if (/^\s*```/.test(line)) {
      inside = !inside;
      continue;
    }
    if (!inside) kept.push(line);
  }
  return kept;
}

/**
 * The shape of the README: title, one Status line, sections in the order of README_SECTIONS (required ones present, optional ones
 * in order when present), a Contents line that links every section, at most SECTION_MAX_LINES lines in a section, and no banned
 * wording. A Status line that claims a test run must link that run as [run <id>](https://github.com/<owner>/<repo>/actions/runs/<id>).
 */
export function checkReadmeStructure(readme) {
  const failures = [];
  const lines = readme.split("\n");
  if (!/^# marketplace-trust\s*$/.test(lines[0] ?? "")) failures.push("README.md must start with the heading '# marketplace-trust'");
  const headings = [];
  let inside = false;
  lines.forEach((line, index) => {
    if (/^\s*```/.test(line)) inside = !inside;
    const match = !inside && /^## (.+?)\s*$/.exec(line);
    if (match) headings.push({ title: match[1], index });
  });
  const position = (title) => README_SECTIONS.findIndex((section) => section.name === title || section.alias === title);
  let last = -1;
  for (const heading of headings) {
    const at = position(heading.title);
    if (at === -1) {
      failures.push(`README section '${heading.title}' is not in the standard list`);
    } else if (at < last) {
      failures.push(`README section '${heading.title}' is out of order`);
    } else {
      last = at;
    }
  }
  for (const section of README_SECTIONS) {
    if (section.required && !headings.some((h) => position(h.title) === README_SECTIONS.indexOf(section))) {
      failures.push(`README is missing the required section '${section.name}'`);
    }
  }
  const starts = [0, ...headings.map((h) => h.index)];
  starts.forEach((start, n) => {
    const end = n + 1 < starts.length ? starts[n + 1] : lines.length;
    const used = outsideCode(lines.slice(start, end).join("\n")).filter((line) => line.trim() !== "").length;
    if (used > SECTION_MAX_LINES) failures.push(`README section '${n === 0 ? "title" : headings[n - 1].title}' has ${used} lines, at most ${SECTION_MAX_LINES} are allowed`);
  });
  const contents = headings.find((h) => h.title === "Contents");
  if (contents) {
    const next = headings.find((h) => h.index > contents.index);
    const body = lines.slice(contents.index + 1, next ? next.index : lines.length).join("\n");
    if (!body.includes(" \u00b7 ")) failures.push("The Contents section must be one line of links separated by ' \u00b7 '");
    for (const heading of headings) {
      if (heading.title !== "Contents" && !body.includes(`](#${slug(heading.title)})`)) failures.push(`Contents does not link the section '${heading.title}'`);
    }
  }
  const status = lines.find((line) => line.startsWith("**Status:**"));
  if (status === undefined) {
    failures.push("README.md needs a '**Status:**' line");
  } else if (/\b(?:ran|passed|green|tests?|CI|workflow|Actions|end-to-end)\b|\brun \d/i.test(status)) {
    const link = /\[run (\d+)\]\(https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/actions\/runs\/(\d+)\)/.exec(status);
    if (!link || link[1] !== link[2]) failures.push("A Status line that claims a test run must link it as [run <id>](https://github.com/<owner>/<repo>/actions/runs/<id>)");
  }
  if (status !== undefined && STATUS_CLAIM_WORDS.test(status) && !STATUS_RUN_LINK.test(status)) {
    failures.push("A Status line that uses a result word (passing, passed, green, tested, ran, proof, proven, verified, works, working, complete, built) must link a run: https://github.com/JEWKoh/marketplace-trust/actions/runs/<id>");
  }
  for (const phrase of BANNED_PHRASES) {
    if (readme.toLowerCase().includes(phrase.toLowerCase())) failures.push(`README must not say '${phrase}'`);
  }
  if (readme.includes("\u2014")) failures.push("README must not contain an em dash");
  if (/\bD-\d+\b|\bK-\d+(?:\.\d+)*\b|\bPart \d+\b/.test(readme)) failures.push("README must not name a decision, task or Part number");
  return { ok: failures.length === 0, failures };
}

/**
 * readme: text. metrics: parsed metrics.json or null. fileExists: (repo relative path) => boolean.
 * spec and steps (optional): SPEC.md text and the e2e steps file, which add the proof script checks.
 * pages (optional): [{ path, text, fraudCaptions }] for docs/PROOF.md and docs/LIMITATIONS.md. Their images (relative to the page)
 * must exist and their numbers must be in metrics.json or in one of sources (texts of other repository files).
 * structure (optional, default false): also run checkReadmeStructure and the fraud caption check on the whole README.
 * @param {{ readme: string, metrics: any, fileExists: (path: string) => boolean, spec?: string, steps?: any, pages?: Array<{ path: string, text: string | null, fraudCaptions?: boolean }>, sources?: string[], structure?: boolean }} input
 */
export function checkReadmeProof({ readme, metrics, fileExists, spec, steps, pages = [], sources = [], structure = false }) {
  const failures = [];
  if (structure) {
    failures.push(...checkReadmeStructure(readme).failures);
    failures.push(...fraudCaptionFailures(readme));
  }
  if (lineCount(readme) > README_MAX_LINES) failures.push(`README.md has ${lineCount(readme)} lines, at most ${README_MAX_LINES} are allowed`);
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
  for (const heading of ["Known limitations", "Honest limits"]) {
    const limits = sectionOf(readme, heading);
    for (const value of quotedNumbers(limits)) {
      if (!numberIsKnown(value, known, sources)) failures.push(`README ${heading}: number ${value} is not in docs/proof/metrics.json or another repository file`);
    }
    if (limits) failures.push(...fraudCaptionFailures(limits));
  }
  for (const page of pages) {
    if (typeof page.text !== "string") {
      failures.push(`${page.path} does not exist`);
      continue;
    }
    const dir = path.posix.dirname(page.path);
    for (const match of page.text.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)) {
      const target = match[1];
      if (/^https?:/.test(target)) continue;
      if (!fileExists(path.posix.normalize(path.posix.join(dir, decodeURI(target.split("#")[0]))))) failures.push(`${page.path}: image does not exist: ${target}`);
    }
    for (const value of quotedNumbers(page.text)) {
      if (!numberIsKnown(value, known, sources)) failures.push(`${page.path}: number ${value} is not in docs/proof/metrics.json or another repository file`);
    }
    if (page.fraudCaptions) failures.push(...fraudCaptionFailures(page.text).map((f) => `${page.path}: ${f}`));
  }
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
  const read = (relative) => (fs.existsSync(path.join(root, relative)) ? fs.readFileSync(path.join(root, relative), "utf8") : null);
  const modelDir = path.join(root, "trust", "models");
  const sources = [
    ...fs.readdirSync(modelDir).filter((f) => f.endsWith(".json")).map((f) => read(`trust/models/${f}`)),
    read("trust/redteam/report.md"),
    read("DECISIONS.md"),
    read("DATA.md"),
  ].filter((text) => text !== null);
  const result = checkReadmeProof({
    readme: fs.readFileSync(path.join(root, "README.md"), "utf8"),
    pages: [
      { path: "docs/PROOF.md", text: read("docs/PROOF.md"), fraudCaptions: true },
      { path: "docs/LIMITATIONS.md", text: read("docs/LIMITATIONS.md") },
      { path: "docs/ARCHITECTURE.md", text: read("docs/ARCHITECTURE.md") },
      { path: "docs/RUN-LOCALLY.md", text: read("docs/RUN-LOCALLY.md") },
      { path: "docs/TESTING.md", text: read("docs/TESTING.md") },
    ],
    sources,
    metrics: fs.existsSync(metricsPath) ? JSON.parse(fs.readFileSync(metricsPath, "utf8")) : null,
    fileExists: (relative) => fs.existsSync(path.join(root, relative)),
    spec: fs.readFileSync(path.join(root, "SPEC.md"), "utf8"),
    steps: JSON.parse(fs.readFileSync(path.join(root, "tests", "e2e", "proof-steps.json"), "utf8")),
    structure: true,
  });
  const linkPages = ["README.md", ...fs.readdirSync(path.join(root, "docs")).filter((f) => f.endsWith(".md")).map((f) => `docs/${f}`)].map((p) => ({ path: p, text: read(p) }));
  const links = checkRelativeLinks({
    pages: linkPages,
    read: (relative) => (fs.existsSync(path.join(root, relative)) ? (fs.statSync(path.join(root, relative)).isFile() ? read(relative) : "") : null),
  });
  result.failures.push(...links.failures);
  result.ok = result.ok && links.ok;
  for (const failure of result.failures) console.log(`FAIL ${failure}`);
  if (!result.ok) process.exit(1);
  console.log("README proof check ok");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
