#!/usr/bin/env node
// Static checks over the repository tree: imports between services, folder rules, `any`, fixed sleeps,
// service URLs, dynamic code, shell commands and built paths (NF-ARC-01, NF-ARC-02, NF-COD-02, NF-TST-01,
// NF-TST-02, NF-SEC-13, NF-SEC-14). Files are passed as [{ path, text }] with repository relative paths.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const TS_SERVICES = ["identity", "catalog", "community", "orders", "moderation"];
export const SERVICE_DIRS = ["web", ...TS_SERVICES, "trust"];

const result = (failures) => ({ ok: failures.length === 0, failures });
const fail = (file, rule, message) => ({ file, rule, message });

// ---------------------------------------------------------------- Source scanner

const REGEX_PREFIX = new Set(["", "(", ",", "=", ":", "[", "!", "&", "|", "?", "{", "}", ";", "+", "-", "*", "%", "<", ">", "~", "^"]);

/**
 * Removes comments. With keepStrings false, string and template text is also dropped (quotes stay,
 * code inside `${...}` stays). Regular expression literals are skipped so quotes inside them do not matter.
 */
export function stripSource(source, { keepStrings = false } = {}) {
  let out = "";
  let i = 0;
  const last = () => out.trimEnd().slice(-1);

  const readQuoted = (quote) => {
    let text = quote;
    i += 1;
    while (i < source.length && source[i] !== quote && source[i] !== "\n") {
      if (source[i] === "\\") {
        text += source[i] + (source[i + 1] ?? "");
        i += 2;
      } else {
        text += source[i];
        i += 1;
      }
    }
    if (source[i] === quote) {
      text += quote;
      i += 1;
    }
    return keepStrings ? text : `${quote}${quote}`;
  };

  const readTemplate = () => {
    let text = "`";
    i += 1;
    while (i < source.length && source[i] !== "`") {
      if (source[i] === "\\") {
        if (keepStrings) text += source[i] + (source[i + 1] ?? "");
        i += 2;
      } else if (source[i] === "$" && source[i + 1] === "{") {
        i += 2;
        let depth = 1;
        let expression = "";
        const saved = out;
        out = "";
        while (i < source.length && depth > 0) {
          if (source[i] === "{") depth += 1;
          if (source[i] === "}") {
            depth -= 1;
            if (depth === 0) break;
          }
          step();
        }
        expression = out;
        out = saved;
        i += 1;
        text += "${" + expression + "}";
      } else {
        if (keepStrings) text += source[i];
        i += 1;
      }
    }
    i += 1;
    return text + "`";
  };

  const readRegex = () => {
    let text = "/";
    i += 1;
    let inClass = false;
    while (i < source.length && source[i] !== "\n") {
      const c = source[i];
      text += c;
      i += 1;
      if (c === "\\") {
        text += source[i] ?? "";
        i += 1;
      } else if (c === "[") inClass = true;
      else if (c === "]") inClass = false;
      else if (c === "/" && !inClass) break;
    }
    while (/[a-z]/.test(source[i] ?? "")) {
      text += source[i];
      i += 1;
    }
    return keepStrings ? text : "/regex/";
  };

  function step() {
    const c = source[i];
    const next = source[i + 1];
    if (c === "/" && next === "/") {
      while (i < source.length && source[i] !== "\n") i += 1;
    } else if (c === "/" && next === "*") {
      const end = source.indexOf("*/", i + 2);
      i = end === -1 ? source.length : end + 2;
      out += " ";
    } else if (c === '"' || c === "'") {
      out += readQuoted(c);
    } else if (c === "`") {
      out += readTemplate();
    } else if (c === "/" && (REGEX_PREFIX.has(last()) || /(?:^|[^\w$])(?:return|typeof|case)\s*$/.test(out))) {
      out += readRegex();
    } else {
      out += c;
      i += 1;
    }
  }

  while (i < source.length) step();
  return out;
}

const isTypeScript = (p) => /\.(ts|tsx|mts|cts)$/.test(p) && !p.endsWith(".d.ts");
const isScript = (p) => /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/.test(p);
const isTestFile = (p) =>
  /(^|\/)tests?\//.test(p) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(p) || /(^|\/)test_[^/]*\.py$/.test(p) || /(^|\/)conftest\.py$/.test(p);
const isServiceSource = (p) => new RegExp(`^(${SERVICE_DIRS.join("|")})/src/`).test(p) && isScript(p) && !isTestFile(p);
const firstSegment = (p) => p.split("/")[0];

// ---------------------------------------------------------------- Imports (NF-ARC-01, NF-ARC-02, NF-ZT-10 base)

function importSpecifiers(text) {
  const code = stripSource(text, { keepStrings: true });
  return [...code.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)["']([^"']+)["']/g)].map((m) => m[1]);
}

function resolveRelative(file, specifier) {
  if (!specifier.startsWith(".")) return null;
  return path.posix.normalize(path.posix.join(path.posix.dirname(file), specifier));
}

/** A service may import its own files, contracts/ and test helpers. Nothing from another service or web. */
export function checkServiceImports(files) {
  const failures = [];
  for (const file of files) {
    const owner = firstSegment(file.path);
    if (!SERVICE_DIRS.includes(owner) || !isScript(file.path)) continue;
    for (const specifier of importSpecifiers(file.text)) {
      const resolved = resolveRelative(file.path, specifier);
      if (resolved === null) continue;
      const target = firstSegment(resolved);
      if (SERVICE_DIRS.includes(target) && target !== owner) {
        failures.push(fail(file.path, "NF-ARC-01", `Imports ${specifier}, which is inside ${target}`));
      }
    }
  }
  return result(failures);
}

/** web/src/shared never imports from web/src/features. */
export function checkSharedImports(files) {
  const failures = [];
  for (const file of files) {
    if (!file.path.startsWith("web/src/shared/") || !isScript(file.path)) continue;
    for (const specifier of importSpecifiers(file.text)) {
      const resolved = resolveRelative(file.path, specifier);
      const intoFeatures = resolved !== null ? resolved.startsWith("web/src/features") : /(^|\/)features(\/|$)/.test(specifier);
      if (intoFeatures) failures.push(fail(file.path, "NF-ARC-02", `shared imports from a feature: ${specifier}`));
    }
  }
  return result(failures);
}

const DUMPING_GROUNDS = new Set(["utils", "helpers", "misc", "common"]);

/** paths: repository relative file paths. No folder or file is named utils, helpers, misc or common. */
export function checkNames(paths) {
  const failures = [];
  for (const file of paths) {
    const segments = file.split("/");
    segments.forEach((segment, index) => {
      const name = (index === segments.length - 1 ? segment.split(".")[0] : segment).toLowerCase();
      if (DUMPING_GROUNDS.has(name)) failures.push(fail(file, "NF-ARC-02", `"${segment}" is a dumping-ground name`));
    });
  }
  return result(failures);
}

/** Each existing service folder has its own manifest and lockfile (Python: pyproject and pinned requirements). */
export function checkManifests(root) {
  const failures = [];
  for (const service of SERVICE_DIRS) {
    if (!fs.existsSync(path.join(root, service))) continue;
    const required = service === "trust" ? ["pyproject.toml", "requirements.txt"] : ["package.json", "package-lock.json"];
    for (const name of required) {
      if (!fs.existsSync(path.join(root, service, name))) failures.push(fail(`${service}/${name}`, "NF-ARC-01", `${service} has no ${name}`));
    }
  }
  return result(failures);
}

// ---------------------------------------------------------------- Strict TypeScript (NF-COD-02)

const ANY_PATTERNS = [/:\s*any\b/, /\bas\s+any\b/, /<\s*any\s*[>,[]/, /,\s*any\s*[>,)\]]/, /\bany\s*\[\]/, /[|&]\s*any\b/, /\bany\s*[|&]/];

export function checkNoAny(files) {
  const failures = [];
  for (const file of files) {
    if (!isTypeScript(file.path)) continue;
    const code = stripSource(file.text);
    if (ANY_PATTERNS.some((pattern) => pattern.test(code))) failures.push(fail(file.path, "NF-COD-02", "Uses the any type"));
  }
  return result(failures);
}

export function checkTsconfigStrict(files) {
  const failures = [];
  for (const file of files) {
    if (!/(^|\/)tsconfig[^/]*\.json$/.test(file.path)) continue;
    const text = file.text;
    const strictOff = /"strict"\s*:\s*false/.test(text);
    const strictOn = /"strict"\s*:\s*true/.test(text) || /"extends"\s*:/.test(text);
    if (strictOff || !strictOn) failures.push(fail(file.path, "NF-COD-02", 'tsconfig must set "strict": true'));
  }
  return result(failures);
}

// ---------------------------------------------------------------- Test layout (NF-TST-01, NF-TST-02)

const SLEEP_TS = [/\bsetTimeout\s*\(/, /\bwaitForTimeout\s*\(/, /(?<![.\w])sleep\s*\(/, /\bdelay\s*\(\s*\d/];
const SLEEP_PY = [/\btime\.sleep\s*\(/, /\basyncio\.sleep\s*\(/, /(?<![.\w])sleep\s*\(/];

export function checkNoSleeps(files) {
  const failures = [];
  for (const file of files) {
    if (!isTestFile(file.path)) continue;
    let patterns;
    let code;
    if (isScript(file.path)) {
      patterns = SLEEP_TS;
      code = stripSource(file.text);
    } else if (file.path.endsWith(".py")) {
      patterns = SLEEP_PY;
      code = file.text.replace(/^\s*#.*$/gm, "");
    } else continue;
    if (patterns.some((pattern) => pattern.test(code))) failures.push(fail(file.path, "NF-TST-02", "Uses a fixed sleep or timeout in a test"));
  }
  return result(failures);
}

const BATCH_FOLDERS = {
  "1.3": ["web/src"],
  "2.2": ["identity/tests/unit", "identity/tests/api", "identity/tests/integration"],
  "3.2": ["catalog/tests/unit", "catalog/tests/api", "catalog/tests/integration"],
  "4.2": ["orders/tests/unit", "orders/tests/api", "orders/tests/integration"],
  "5.3": ["trust/tests/unit", "trust/tests/api", "trust/tests/integration"],
  "6.2": ["community/tests/unit", "community/tests/api", "community/tests/integration"],
  "7.2": ["moderation/tests/unit", "moderation/tests/api", "moderation/tests/integration"],
  "9.2": ["tests/e2e"],
};

/** Batches whose implementation task (K-N.M.2) is ticked in SPEC.md, in the order they appear. */
export function doneBatchesFromSpec(spec) {
  return [...new Set([...spec.matchAll(/^- \[x\] K-(\d+\.\d+)\.2\b/gm)].map((m) => m[1]))];
}

/** Each service and tests/e2e must have its test folders once its batch is done. */
export function checkTestFolders(root, doneBatches) {
  const failures = [];
  for (const batch of doneBatches) {
    for (const folder of BATCH_FOLDERS[batch] ?? []) {
      if (!fs.existsSync(path.join(root, folder))) failures.push(fail(folder, "NF-TST-01", `Batch ${batch} is done but ${folder} does not exist`));
    }
  }
  return result(failures);
}

// ---------------------------------------------------------------- Configuration and dynamic code (NF-SEC-13, NF-SEC-14)

const LITERAL_SERVICE_URL = /https?:\/\/(?:127\.0\.0\.1|localhost|0\.0\.0\.0|\[::1\])(?::\d+)?/;

export function checkServiceUrls(files) {
  const failures = [];
  for (const file of files) {
    if (!isServiceSource(file.path) || file.path.includes("/config/")) continue;
    if (LITERAL_SERVICE_URL.test(stripSource(file.text, { keepStrings: true }))) {
      failures.push(fail(file.path, "NF-SEC-13", "Literal service URL outside the config folder"));
    }
  }
  return result(failures);
}

const REQUEST_URL_PATTERNS = [
  /\b(?:req|request)\.(?:body|query|params|headers)\b[^;\n]*?(?:url|uri|host|endpoint|target|callback|redirect)/i,
  /\b(?:fetch|axios(?:\.\w+)?|got|http\.request|https\.request|new\s+URL)\s*\(\s*[^)\n]*\b(?:req|request)\.(?:body|query|params|headers)\b/,
];

export function checkRequestUrls(files) {
  const failures = [];
  for (const file of files) {
    if (!isServiceSource(file.path)) continue;
    const code = stripSource(file.text);
    if (REQUEST_URL_PATTERNS.some((pattern) => pattern.test(code))) {
      failures.push(fail(file.path, "NF-SEC-13", "A URL is taken from the request"));
    }
  }
  return result(failures);
}

export function checkDynamicCode(files) {
  const failures = [];
  for (const file of files) {
    if (!isServiceSource(file.path)) continue;
    const code = stripSource(file.text);
    if (/(?<![.\w$])eval\s*\(/.test(code)) failures.push(fail(file.path, "NF-SEC-14", "Uses eval"));
    if (/\bnew\s+Function\b|(?<![.\w$])Function\s*\(/.test(code)) failures.push(fail(file.path, "NF-SEC-14", "Uses new Function"));
    if (/\bdangerouslySetInnerHTML\b/.test(code)) failures.push(fail(file.path, "NF-SEC-11", "Uses dangerouslySetInnerHTML"));
  }
  return result(failures);
}

const INPUT_WORDS = /\b(?:req|request|input|params|query|body|userInput)\b/;
const FILE_CALL =
  /\b(?:readFile|readFileSync|createReadStream|createWriteStream|writeFile|writeFileSync|appendFile|appendFileSync|open|openSync|sendFile|readdir|readdirSync|unlink|unlinkSync|rm|rmSync|stat|statSync|access|accessSync)\s*\(([^;\n]*)/g;
const PATH_BUILD = /\bpath\.(?:join|resolve)\s*\(([^;\n]*)/g;

export function checkShellAndPaths(files) {
  const failures = [];
  for (const file of files) {
    if (!isServiceSource(file.path)) continue;
    const withStrings = stripSource(file.text, { keepStrings: true });
    if (/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)["'](?:node:)?child_process["']/.test(withStrings)) {
      failures.push(fail(file.path, "NF-SEC-14", "Imports child_process"));
    }
    const code = stripSource(file.text);
    for (const pattern of [FILE_CALL, PATH_BUILD]) {
      for (const match of code.matchAll(pattern)) {
        if (INPUT_WORDS.test(match[1])) failures.push(fail(file.path, "NF-SEC-14", "A file path is built from input"));
      }
    }
  }
  return result(failures);
}

// ---------------------------------------------------------------- Schemas (NF-DAT-02)

function otherSchemas(service) {
  return TS_SERVICES.filter((name) => name !== service);
}

function namesSchema(text, schema) {
  return new RegExp(`(?<![\\w.])"?${schema}"?\\s*\\.\\s*"?[A-Za-z_]`).test(text);
}

/** A migration of one service never names another service's schema (no join, no foreign key). */
export function checkMigrations(files) {
  const failures = [];
  for (const file of files) {
    const match = /^([a-z]+)\/migrations\/[^/]+\.sql$/.exec(file.path);
    if (!match || !TS_SERVICES.includes(match[1])) continue;
    const sql = file.text.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/--[^\n]*/g, "");
    for (const schema of otherSchemas(match[1])) {
      if (namesSchema(sql, schema)) failures.push(fail(file.path, "NF-DAT-02", `The migration names the ${schema} schema`));
    }
  }
  return result(failures);
}

const SQL_WORDS = /\b(?:select|insert\s+into|update|delete\s+from|from|join)\b/i;
const STRING_LITERAL = /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g;

/** A SQL string in the source of one service never names another service's schema. */
export function checkQueries(files) {
  const failures = [];
  for (const file of files) {
    const owner = firstSegment(file.path);
    if (!TS_SERVICES.includes(owner) || !isServiceSource(file.path)) continue;
    const code = stripSource(file.text, { keepStrings: true });
    for (const literal of code.match(STRING_LITERAL) ?? []) {
      if (!SQL_WORDS.test(literal)) continue;
      for (const schema of otherSchemas(owner)) {
        if (namesSchema(literal, schema)) failures.push(fail(file.path, "NF-DAT-02", `A SQL string names the ${schema} schema`));
      }
    }
  }
  return result(failures);
}

// ---------------------------------------------------------------- Repository run

const SKIP = new Set([".git", "node_modules", ".venv", ".next", "dist", "coverage", "__pycache__", ".pytest_cache"]);

export function collectFiles(root, dir = "", found = []) {
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const relative = dir === "" ? entry.name : `${dir}/${entry.name}`;
    if (entry.isDirectory()) collectFiles(root, relative, found);
    else found.push({ path: relative, text: "" });
  }
  return found;
}

/** Runs every check that applies to the files that exist today. */
export function checkRepository(root) {
  const listed = collectFiles(root);
  const files = listed.map((f) => ({
    path: f.path,
    text: /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs|py|json|sql)$/.test(f.path) && !/package-lock\.json$/.test(f.path)
      ? fs.readFileSync(path.join(root, f.path), "utf8")
      : "",
  }));
  const sourcePaths = files.map((f) => f.path).filter((p) => new RegExp(`^(${SERVICE_DIRS.join("|")})/src/`).test(p));
  const spec = fs.readFileSync(path.join(root, "SPEC.md"), "utf8");
  const checks = [
    checkServiceImports(files),
    checkSharedImports(files),
    checkNames(sourcePaths),
    checkManifests(root),
    checkNoAny(files),
    checkTsconfigStrict(files),
    checkNoSleeps(files),
    checkTestFolders(root, doneBatchesFromSpec(spec)),
    checkServiceUrls(files),
    checkRequestUrls(files),
    checkDynamicCode(files),
    checkShellAndPaths(files),
    checkMigrations(files),
    checkQueries(files),
  ];
  return result(checks.flatMap((c) => c.failures));
}

function main() {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  const outcome = checkRepository(root);
  for (const f of outcome.failures) console.log(`FAIL ${f.rule} ${f.file}: ${f.message}`);
  if (!outcome.ok) process.exit(1);
  console.log("boundary checks ok");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
