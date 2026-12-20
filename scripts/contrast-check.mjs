#!/usr/bin/env node
// Checks every colour pair in UIUX.md section 2.1 with the WCAG relative-luminance formula (NF-A11Y-01).
// Normal text needs 4.5 to 1. Large text, component borders and focus rings need 3 to 1.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REQUIRED = { text: 4.5, large: 3, component: 3 };
const ALIASES = { white: "#FFFFFF", "focus ring": "primary" };

function channel(value) {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex) {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) throw new Error(`Not a #RRGGBB colour: ${hex}`);
  const n = parseInt(match[1], 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

export function contrastRatio(fg, bg) {
  const a = luminance(fg);
  const b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** pairs: [{ name, fg, bg, kind: "text" | "large" | "component" }] */
export function checkPairs(pairs) {
  const results = pairs.map((pair) => {
    const required = REQUIRED[pair.kind];
    if (required === undefined) throw new Error(`Unknown kind ${pair.kind} for ${pair.name}`);
    const ratio = contrastRatio(pair.fg, pair.bg);
    return { name: pair.name, ratio, required, pass: ratio >= required };
  });
  const failures = results.filter((r) => !r.pass);
  return { ok: failures.length === 0, results, failures };
}

function sectionBetween(markdown, startHeading, endHeading) {
  const start = markdown.indexOf(startHeading);
  if (start === -1) throw new Error(`Heading not found: ${startHeading}`);
  const end = markdown.indexOf(endHeading, start);
  return markdown.slice(start, end === -1 ? undefined : end);
}

/** Reads the token table and the pair table of UIUX.md section 2.1. */
export function parseUiux(markdown) {
  const section = sectionBetween(markdown, "### 2.1 Colour", "### 2.2");
  const tokens = {};
  const pairs = [];
  for (const line of section.split("\n")) {
    if (!line.startsWith("|")) continue;
    const cells = line.split("|").slice(1, -1).map((c) => c.trim());
    if (cells.length < 3) continue;
    if (cells[0].startsWith("`--")) {
      const names = [...cells[0].matchAll(/`--([a-z-]+)`/g)].map((m) => m[1]);
      const values = cells[1].split(",").map((v) => v.trim());
      names.forEach((name, i) => {
        if (/^#[0-9a-f]{6}$/i.test(values[i] ?? "")) tokens[name] = values[i];
      });
    } else if (/ on /.test(cells[0]) && /^\d/.test(cells[2])) {
      const label = cells[0].replace(/\s*\([^)]*\)/g, "");
      const [fgName, bgName] = label.split(" on ").map((s) => s.trim());
      const required = parseFloat(cells[2]);
      pairs.push({
        name: cells[0],
        fgName,
        bgName,
        documented: parseFloat(cells[1]),
        required,
        kind: required >= 4.5 ? "text" : "component",
      });
    }
  }
  return { tokens, pairs };
}

function resolveColour(name, tokens) {
  const alias = ALIASES[name] ?? name;
  if (alias.startsWith("#")) return alias;
  const value = tokens[alias];
  if (!value) throw new Error(`Unknown colour name in UIUX.md pair table: ${name}`);
  return value;
}

/** Checks every pair of UIUX.md, and that the ratio written in the table is the computed one. */
export function checkUiux(markdown) {
  const { tokens, pairs } = parseUiux(markdown);
  const resolved = pairs.map((pair) => ({
    name: pair.name,
    fg: resolveColour(pair.fgName, tokens),
    bg: resolveColour(pair.bgName, tokens),
    kind: pair.kind,
  }));
  const checked = checkPairs(resolved);
  const failures = [...checked.failures];
  checked.results.forEach((result, i) => {
    const documented = pairs[i].documented;
    if (Math.abs(result.ratio - documented) > 0.01) {
      failures.push({ ...result, pass: false, note: `UIUX.md says ${documented}, computed ${result.ratio.toFixed(2)}` });
    }
  });
  return { ok: failures.length === 0, results: checked.results, failures };
}

function main() {
  const file = process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "UIUX.md");
  const result = checkUiux(fs.readFileSync(file, "utf8"));
  for (const r of result.results) {
    console.log(`${r.pass ? "ok  " : "FAIL"} ${r.ratio.toFixed(2)} (needs ${r.required}) ${r.name}`);
  }
  for (const f of result.failures.filter((x) => x.note)) console.log(`FAIL ${f.name}: ${f.note}`);
  if (!result.ok) process.exit(1);
  console.log(`${result.results.length} pairs checked`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
