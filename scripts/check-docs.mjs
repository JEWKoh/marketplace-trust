#!/usr/bin/env node
// Document checks (NF-DOC-02, NF-DOC-03, NF-DOC-06, NF-A11Y-08, NF-AUT-01, D-14).
// Usage: node scripts/check-docs.mjs   (runs every check on this repository)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const result = (failures) => ({ ok: failures.length === 0, failures });

// ---------------------------------------------------------------- PROGRESS.md (NF-DOC-03, NF-DOC-06)

export function checkProgressLength(text, max = 25) {
  const count = text.replace(/\n+$/, "").split("\n").length;
  return result(count > max ? [`PROGRESS.md has ${count} lines, at most ${max} are allowed`] : []);
}

export function checkProgressFields(text) {
  const failures = [];
  if (!/^Last completed Part:/m.test(text)) failures.push("PROGRESS.md has no 'Last completed Part:' field");
  if (!/^Branch:.*Pull request:?/m.test(text)) failures.push("PROGRESS.md has no 'Branch: ... Pull request: ...' field");
  if (!/^Next step:/m.test(text)) failures.push("PROGRESS.md has no 'Next step:' field");
  if (!/^Open problems:/m.test(text)) failures.push("PROGRESS.md has no 'Open problems:' field");
  return result(failures);
}

// ---------------------------------------------------------------- Traceability (NF-DOC-02)

function sectionOf(text, heading) {
  const start = text.indexOf(heading);
  if (start === -1) return "";
  const rest = text.slice(start + heading.length);
  const next = /^#{1,3} /m.exec(rest);
  return next ? rest.slice(0, next.index) : rest;
}

function tableRows(text) {
  return text
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()));
}

/** spec: SPEC.md text. designs: the text of each part design.md. */
export function checkTraceability({ spec, designs }) {
  const failures = [];
  const tasks = new Set([...spec.matchAll(/^- \[[ x]\] (K-\d+\.\d+\.\d+)\b/gm)].map((m) => m[1]));
  const traceStart = spec.indexOf("## 17. Requirements and traceability");
  const trace = traceStart === -1 ? "" : spec.slice(traceStart);
  for (const cells of tableRows(trace)) {
    if (cells.length < 6 || !/^(F|NF)-[A-Z0-9]+-\d+$/.test(cells[0])) continue;
    const ids = cells[5].match(/K-\d+\.\d+\.\d+/g) ?? [];
    if (ids.length === 0) failures.push(`${cells[0]} has no task in SPEC.md section 17`);
    for (const id of ids) if (!tasks.has(id)) failures.push(`${cells[0]} names ${id}, which is not a task in SPEC.md section 2`);
  }
  const owners = new Map();
  for (const design of designs) {
    const mapped = new Set();
    for (const cells of tableRows(sectionOf(design, "### Requirement covered by each test"))) {
      if (cells.length < 2 || !/^(F|NF)-[A-Z0-9]+-\d+$/.test(cells[0])) continue;
      for (const id of cells[1].match(/T-[A-Z0-9]+-\d+/g) ?? []) {
        mapped.add(id);
        if (!owners.has(id)) owners.set(id, new Set());
        owners.get(id).add(cells[0]);
      }
    }
    for (const cells of tableRows(design)) {
      if (cells.length >= 6 && /^T-[A-Z0-9]+-\d+$/.test(cells[0]) && mapped.size > 0 && !mapped.has(cells[0])) {
        failures.push(`${cells[0]} is a test row without a requirement in the coverage map`);
      }
    }
  }
  for (const [id, requirements] of owners) {
    if (requirements.size > 1) failures.push(`${id} covers two requirements: ${[...requirements].join(", ")}`);
  }
  return result(failures);
}

/** The codes and statuses of SPEC.md section 5.3 must equal contracts/errors.ts. */
export function checkErrorCodes(spec, errorsSource) {
  const failures = [];
  const table = sectionOf(spec, "### 5.3 Error body and codes");
  const documented = new Map();
  for (const cells of tableRows(table)) {
    if (/^E_[A-Z_]+$/.test(cells[0] ?? "")) documented.set(cells[0], Number(cells[1]));
  }
  const defined = new Map([...errorsSource.matchAll(/\b(E_[A-Z_]+)\s*:\s*(\d{3})\b/g)].map((m) => [m[1], Number(m[2])]));
  for (const [code, status] of documented) {
    if (!defined.has(code)) failures.push(`${code} is in SPEC.md section 5.3 but not in contracts/errors.ts`);
    else if (defined.get(code) !== status) failures.push(`${code} is ${status} in SPEC.md and ${defined.get(code)} in contracts/errors.ts`);
  }
  for (const code of defined.keys()) if (!documented.has(code)) failures.push(`${code} is in contracts/errors.ts but not in SPEC.md section 5.3`);
  if (documented.size === 0) failures.push("No error codes were found in SPEC.md section 5.3");
  return result(failures);
}

// ---------------------------------------------------------------- Conformance claims (NF-A11Y-08)

const CLAIM_WORDS = /\b(complian(?:t|ce)|complies|comply|conform(?:s|ant|ance|ing)?|meets|passes|certified)\b/i;
const NEGATIONS =
  /\b(no|not|never|nor|none|without|cannot|neither|claim of|claims of|out of scope|does not|do not)\b|n't/i;

/** files: [{ path, text }]. A sentence that names WCAG and says complies, conforms or meets fails unless it denies it. */
export function checkNoConformanceClaim(files) {
  const failures = [];
  for (const file of files) {
    for (const sentence of file.text.split(/(?<=[.!?])\s+|\n+/)) {
      if (/WCAG/i.test(sentence) && CLAIM_WORDS.test(sentence) && !NEGATIONS.test(sentence) && !/\bfixtures?\b/i.test(sentence)) {
        failures.push({ file: file.path, sentence: sentence.trim().slice(0, 160) });
      }
    }
  }
  return result(failures);
}

// ---------------------------------------------------------------- Autonomy rules (NF-AUT-01)

const WAITING =
  /\b(stop and wait|waits? for|waiting for|awaits?|until the owner|owner (?:must |has to |should )?approv|needs? (?:the owner's )?approval|requires? (?:the owner's )?approval|asks? the owner)/i;
const WAITING_EXEMPT =
  /\b(hard[- ]stops?|does not wait|do not wait|no waiting|without waiting|not wait|never wait|override|overrides|waits? for (?:a )?condition|nothing waits)\b/i;

export function checkAutonomy(spec) {
  const failures = [];
  const start = spec.indexOf("## 14. Agent rules");
  const end = spec.indexOf("## 15. ");
  if (start === -1 || end === -1) return result(["SPEC.md section 14 was not found"]);
  const section = spec.slice(start, end);
  for (let n = 1; n <= 7; n += 1) {
    if (!new RegExp(`^${n}\\. [A-Z]`, "m").test(section)) failures.push(`SPEC.md section 14 has no autonomy rule ${n}`);
  }
  const hardStops = /^3\. Hard stops\.[^\n]*/m.exec(section)?.[0] ?? "";
  for (const needle of ["failed twice", "credentials", "alter the stack", "destructive", "not merged", "tests cannot run"]) {
    if (!hardStops.includes(needle)) failures.push(`The hard-stop list in rule 3 does not mention "${needle}"`);
  }
  // Table rows only name scenarios and requirements, so they are not read as instructions.
  const prose = spec.split("\n").filter((line) => !line.startsWith("|")).join("\n");
  for (const sentence of prose.split(/(?<=[.!?])\s+|\n+/)) {
    if (WAITING.test(sentence) && !WAITING_EXEMPT.test(sentence)) {
      failures.push(`A sentence outside the hard-stop list waits for approval: "${sentence.trim().slice(0, 140)}"`);
    }
  }
  return result(failures);
}

// ---------------------------------------------------------------- Feature files and test titles (D-14)

/** Every scenario has exactly one F-ID or NF-ID tag and exactly one T-ID tag. */
export function checkFeatureTags(text) {
  const failures = [];
  const seen = new Set();
  let tags = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("@")) {
      tags = tags.concat(line.split(/\s+/));
    } else if (/^Scenario( Outline)?:/.test(line)) {
      const requirements = tags.filter((t) => /^@(F|NF)-[A-Z0-9]+-\d+$/.test(t));
      const tests = tags.filter((t) => /^@T-[A-Z0-9]+-\d+$/.test(t));
      const name = line.replace(/^Scenario( Outline)?:\s*/, "");
      if (requirements.length !== 1) failures.push(`Scenario "${name}" has ${requirements.length} F-ID tags, it needs exactly one`);
      if (tests.length !== 1) failures.push(`Scenario "${name}" has ${tests.length} T-ID tags, it needs exactly one`);
      for (const t of tests) {
        if (seen.has(t)) failures.push(`Scenario "${name}" repeats ${t}`);
        seen.add(t);
      }
      tags = [];
    } else if (line !== "" && !line.startsWith("#")) {
      tags = [];
    }
  }
  return result(failures);
}

/** A test title starts with a T-ID, an NF-ID, an F-ID, or D-14 for the feature file check itself. */
export function checkTestTitles(titles) {
  const failures = titles.filter((title) => !/^((T|NF|F)-[A-Z0-9]+-\d+|D-\d+)\b/.test(title)).map((title) => `Test title has no ID: "${title}"`);
  return result(failures);
}

// ---------------------------------------------------------------- Repository run

function walk(root, dir, found, skip) {
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const relative = dir === "" ? entry.name : `${dir}/${entry.name}`;
    if (skip.has(entry.name)) continue;
    if (entry.isDirectory()) walk(root, relative, found, skip);
    else found.push(relative);
  }
}

export function collectClaimFiles(root) {
  const skip = new Set([".git", "node_modules", ".venv", ".next", "dist", "coverage", "tests", "__pycache__", ".pytest_cache"]);
  const files = [];
  walk(root, "", files, skip);
  return files
    .filter((f) => /\.(md|mdx|html|tsx?|txt)$/.test(f))
    .map((f) => ({ path: f, text: fs.readFileSync(path.join(root, f), "utf8") }));
}

export function checkRepository(root) {
  const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");
  const specsDir = path.join(root, ".kiro", "specs");
  const designs = fs
    .readdirSync(specsDir)
    .filter((name) => fs.existsSync(path.join(specsDir, name, "design.md")))
    .map((name) => read(`.kiro/specs/${name}/design.md`));
  const spec = read("SPEC.md");
  const featureDir = path.join(root, "tests", "features");
  const features = fs.existsSync(featureDir) ? fs.readdirSync(featureDir).filter((f) => f.endsWith(".feature")) : [];
  const checks = {
    "PROGRESS.md length": checkProgressLength(read("PROGRESS.md")),
    "PROGRESS.md fields": checkProgressFields(read("PROGRESS.md")),
    traceability: checkTraceability({ spec, designs }),
    "error codes": checkErrorCodes(spec, read("contracts/errors.ts")),
    "conformance claims": checkNoConformanceClaim(collectClaimFiles(root)),
    "autonomy rules": checkAutonomy(spec),
  };
  for (const feature of features) checks[`feature tags ${feature}`] = checkFeatureTags(read(`tests/features/${feature}`));
  return checks;
}

function main() {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  let failed = false;
  for (const [name, check] of Object.entries(checkRepository(root))) {
    console.log(`${check.ok ? "ok  " : "FAIL"} ${name}`);
    for (const failure of check.failures) console.log(`       ${typeof failure === "string" ? failure : JSON.stringify(failure)}`);
    if (!check.ok) failed = true;
  }
  if (failed) process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
