#!/usr/bin/env node
// Static checks over the web source (NF-A11Y-06, NF-A11Y-07, NF-ZT-09, NF-ZT-10). This is the web "lint" step:
// no linter package is in DECISIONS.md D-15, so the rules that matter for this project are plain code with fixture tests.
// Files are passed as [{ path, text }] with paths relative to web/.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { stripSource } from "../../scripts/check-boundaries.mjs";

const result = (failures) => ({ ok: failures.length === 0, failures });
const fail = (file, rule, message) => ({ file, rule, message });

const isTest = (p) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(p) || /(^|\/)tests\//.test(p);
const isScript = (p) => /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/.test(p);

// ---------------------------------------------------------------- NF-A11Y-06: no clickable div or span

const NON_INTERACTIVE = new Set([
  "div", "span", "p", "li", "ul", "ol", "section", "article", "header", "footer", "main", "nav", "aside",
  "h1", "h2", "h3", "h4", "h5", "h6", "img", "svg", "table", "thead", "tbody", "tr", "td", "th", "figure", "strong", "em",
]);
const CLICK_HANDLER = /\bon(?:Click|DoubleClick|MouseDown|MouseUp)\s*=/;

/** Returns the attribute text of the JSX tag that starts at `from` (just after the tag name). */
function readTagAttributes(code, from) {
  let depth = 0;
  for (let i = from; i < code.length; i += 1) {
    const c = code[i];
    if (c === "{") depth += 1;
    else if (c === "}") depth -= 1;
    else if (c === ">" && depth <= 0 && code[i - 1] !== "=") return code.slice(from, i);
  }
  return code.slice(from);
}

/** An element that is not a button, link or form control must not carry a click handler. */
export function checkNoClickableNonInteractive(files) {
  const failures = [];
  for (const file of files) {
    if (!/\.(tsx|jsx)$/.test(file.path)) continue;
    const code = stripSource(file.text);
    for (const match of code.matchAll(/<([a-z][a-z0-9]*)\b/g)) {
      if (!NON_INTERACTIVE.has(match[1])) continue;
      const attributes = readTagAttributes(code, match.index + match[0].length);
      if (CLICK_HANDLER.test(attributes)) failures.push(fail(file.path, "NF-A11Y-06", `A click handler is on <${match[1]}>, use a button or a link`));
    }
  }
  return result(failures);
}

// ---------------------------------------------------------------- NF-ZT-09: components do not fetch

const COMPONENT_FILE = /^src\/(?:shared\/ui\/|features\/[^/]+\/components\/|app\/).*\.tsx$/;
const FETCH_PATTERNS = [/(?<![.\w$])fetch\s*\(/, /\b(?:window|globalThis|self)\s*\.\s*fetch\b/, /\bXMLHttpRequest\b/, /\baxios\b/];

/** Components and pages never call fetch. Hooks, server clients and route handlers may. */
export function checkNoFetchInComponents(files) {
  const failures = [];
  for (const file of files) {
    if (!COMPONENT_FILE.test(file.path) || isTest(file.path)) continue;
    const code = stripSource(file.text, { keepStrings: true });
    if (FETCH_PATTERNS.some((pattern) => pattern.test(code))) failures.push(fail(file.path, "NF-ZT-09", "A component calls fetch, use a hook or a server client"));
  }
  return result(failures);
}

// ---------------------------------------------------------------- NF-ZT-10: features import through index.ts

function importSpecifiers(text) {
  // Statements at the start of a line only, so that import text inside a string (a test fixture) is not read.
  const code = stripSource(text, { keepStrings: true });
  const statements = [...code.matchAll(/^[ \t]*(?:import|export)\b[^"';]*?\bfrom\s*["']([^"']+)["']/gm)];
  const bare = [...code.matchAll(/^[ \t]*import\s*["']([^"']+)["']/gm)];
  const dynamic = [...code.matchAll(/^[^"'`\n]*?\bimport\s*\(\s*["']([^"']+)["']/gm)];
  return [...statements, ...bare, ...dynamic].map((m) => m[1]);
}

function resolveSpecifier(file, specifier) {
  if (specifier.startsWith("@/")) return path.posix.join("src", specifier.slice(2));
  if (specifier.startsWith(".")) return path.posix.normalize(path.posix.join(path.posix.dirname(file), specifier));
  return null;
}

/** A file outside a feature, or in another feature, reaches a feature only through features/<name>/index. */
export function checkFeatureImports(files) {
  const failures = [];
  for (const file of files) {
    if (!isScript(file.path)) continue;
    const own = /^src\/features\/([^/]+)\//.exec(file.path)?.[1];
    for (const specifier of importSpecifiers(file.text)) {
      const resolved = resolveSpecifier(file.path, specifier);
      const target = resolved === null ? null : /^src\/features\/([^/]+)(?:\/(.*))?$/.exec(resolved);
      if (target === null || target[1] === own) continue;
      const rest = target[2];
      if (rest !== undefined && !/^index(?:\.[cm]?[jt]sx?)?$/.test(rest)) {
        failures.push(fail(file.path, "NF-ZT-10", `Imports ${specifier}, use features/${target[1]}/index.ts`));
      }
    }
  }
  return result(failures);
}

// ---------------------------------------------------------------- NF-A11Y-07: component tests query by role or label

const TEST_QUERIES = [
  { pattern: /\b(?:get|query|find)(?:All)?ByTestId\b/, message: "Finds an element by test id, use a role, label or text" },
  { pattern: /\.querySelector(?:All)?\s*\(/, message: "Finds an element with a CSS selector, use a role, label or text" },
];

export function checkTestQueries(files) {
  const failures = [];
  for (const file of files) {
    if (!/\.test\.tsx$/.test(file.path)) continue;
    const code = stripSource(file.text);
    for (const { pattern, message } of TEST_QUERIES) if (pattern.test(code)) failures.push(fail(file.path, "NF-A11Y-07", message));
  }
  return result(failures);
}

// ---------------------------------------------------------------- Repository run

export function checkWebSource(files) {
  const checks = [checkNoClickableNonInteractive(files), checkNoFetchInComponents(files), checkFeatureImports(files), checkTestQueries(files)];
  return result(checks.flatMap((c) => c.failures));
}

/** Reads every script under web/src and web/tests. Paths are relative to web/. */
export function collectWebFiles(webRoot) {
  const found = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(path.join(webRoot, dir), { withFileTypes: true })) {
      const relative = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(relative);
      else if (isScript(relative)) found.push({ path: relative, text: fs.readFileSync(path.join(webRoot, relative), "utf8") });
    }
  };
  for (const top of ["src", "tests"]) if (fs.existsSync(path.join(webRoot, top))) walk(top);
  return found;
}

function main() {
  const webRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  const outcome = checkWebSource(collectWebFiles(webRoot));
  for (const f of outcome.failures) console.log(`FAIL ${f.rule} ${f.file}: ${f.message}`);
  if (!outcome.ok) process.exit(1);
  console.log("web source checks ok");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
