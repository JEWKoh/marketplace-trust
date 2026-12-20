#!/usr/bin/env node
// Re-checks the licence, row counts and source URL of the 4 datasets in DATA.md against the live sources.
// Meant to run from a GitHub Actions runner (.github/workflows/datasets-check.yml). The authoring sandbox cannot reach
// huggingface.co or archive.ics.uci.edu (HTTP 403), so this script has never run against the real sites.
// It reads and prints only. It exits 1 on any difference or any fetch problem, and 0 only when every claim matches.
import { fileURLToPath } from "node:url";
import path from "node:path";

/** The claims of DATA.md section 1. Row counts of amazon_polarity are the per-class claim times two classes. */
export const EXPECTED = [
  { id: "deepset/prompt-injections", source: "https://huggingface.co/datasets/deepset/prompt-injections", license: "apache-2.0", rows: { train: 546, test: 116 } },
  { id: "fancyzhx/amazon_polarity", source: "https://huggingface.co/datasets/fancyzhx/amazon_polarity", license: "apache-2.0", rows: { train: 3600000, test: 400000 } },
  { id: "google/civil_comments", source: "https://huggingface.co/datasets/google/civil_comments", license: "cc0-1.0", rows: { train: 1804874, validation: 97320, test: 97320 } },
  { id: "uci/228", source: "https://archive.ics.uci.edu/dataset/228/sms+spam+collection", license: "CC BY 4.0", rows: { all: 5574 } },
];

const normalise = (value) => String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** expected: one entry of EXPECTED. actual: { license, rows, urlStatus }. */
export function compareDataset(expected, actual) {
  const differences = [];
  if (actual.license === null || actual.license === undefined || normalise(actual.license) !== normalise(expected.license)) {
    differences.push(`licence: expected ${expected.license}, found ${actual.license ?? "none"}`);
  }
  for (const [split, count] of Object.entries(expected.rows)) {
    const found = actual.rows?.[split];
    if (found !== count) differences.push(`rows ${split}: expected ${count}, found ${found ?? "missing"}`);
  }
  if (!(actual.urlStatus >= 200 && actual.urlStatus < 300)) {
    differences.push(`source ${expected.source}: HTTP status ${actual.urlStatus ?? "none"}`);
  }
  return { ok: differences.length === 0, differences };
}

/** card: response of https://huggingface.co/api/datasets/<id>. size: response of https://datasets-server.huggingface.co/size?dataset=<id>. */
export function parseHfPayloads(card, size) {
  const license = card?.cardData?.license;
  const rows = {};
  const splits = size?.size?.splits;
  if (Array.isArray(splits)) {
    for (const entry of splits) {
      if (typeof entry?.split === "string" && Number.isInteger(entry.num_rows)) rows[entry.split] = (rows[entry.split] ?? 0) + entry.num_rows;
    }
  }
  return { license: typeof license === "string" ? license : null, rows };
}

/** payload: response of https://archive.ics.uci.edu/api/dataset?id=228. The field names are an assumption, not verified. */
export function parseUciPayload(payload) {
  const data = payload?.data;
  const license = data?.license;
  const rows = Number.isInteger(data?.num_instances) ? { all: data.num_instances } : {};
  return { license: typeof license === "string" ? license : null, rows };
}

/** fetched: Map from dataset id to actual. A dataset that was not fetched counts as a difference. */
export function runComparison(fetched) {
  return EXPECTED.map((expected) => {
    const actual = fetched.get(expected.id);
    if (!actual) return { id: expected.id, ok: false, differences: ["not fetched"] };
    return { id: expected.id, ...compareDataset(expected, actual) };
  });
}

export function formatTable(results) {
  const width = Math.max(...results.map((r) => r.id.length));
  const lines = results.map((r) => `${r.id.padEnd(width)} | ${r.ok ? "ok  " : "DIFF"} | ${r.differences.join("; ")}`);
  return lines.join("\n");
}

async function getJson(url) {
  const response = await fetch(url, { headers: { accept: "application/json" } });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.json();
}

async function status(url) {
  const response = await fetch(url, { method: "GET", redirect: "follow" });
  return response.status;
}

async function fetchActual(expected) {
  const urlStatus = await status(expected.source);
  if (expected.id === "uci/228") {
    return { ...parseUciPayload(await getJson("https://archive.ics.uci.edu/api/dataset?id=228")), urlStatus };
  }
  const card = await getJson(`https://huggingface.co/api/datasets/${expected.id}`);
  const size = await getJson(`https://datasets-server.huggingface.co/size?dataset=${encodeURIComponent(expected.id)}`);
  return { ...parseHfPayloads(card, size), urlStatus };
}

async function main() {
  const fetched = new Map();
  const problems = new Map();
  for (const expected of EXPECTED) {
    try {
      fetched.set(expected.id, await fetchActual(expected));
    } catch (error) {
      problems.set(expected.id, error instanceof Error ? error.message : String(error));
    }
  }
  const results = runComparison(fetched).map((r) => (problems.has(r.id) ? { ...r, differences: [`fetch failed: ${problems.get(r.id)}`] } : r));
  console.log(formatTable(results));
  if (results.some((r) => !r.ok)) {
    console.log("At least one claim in DATA.md differs. Stop: do not train until DATA.md and DECISIONS.md D-16 are decided again.");
    process.exit(1);
  }
  console.log("Every claim in DATA.md matches. Record the date and the run in DATA.md (K-5.2.1).");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
