import { afterEach, describe, expect, it } from "vitest";
import {
  checkDynamicCode,
  checkManifests,
  checkNames,
  checkNoAny,
  checkNoSleeps,
  checkRepository,
  checkRequestUrls,
  checkServiceImports,
  checkServiceUrls,
  checkShellAndPaths,
  checkSharedImports,
  checkTestFolders,
  checkTsconfigStrict,
  doneBatchesFromSpec,
} from "../../scripts/check-boundaries.mjs";
import { readRepoFile, repoRoot } from "../helpers/repo-root.js";
import { makeTree, removeTrees } from "../helpers/temp-tree.js";

afterEach(removeTrees);

const file = (path: string, text: string): { path: string; text: string } => ({ path, text });
const filesOf = (result: { failures: Array<{ file: string }> }): string[] => result.failures.map((f) => f.file);

describe("service boundaries (NF-ARC-01)", () => {
  it("T-ARC-001 an import across services fails and names the file", () => {
    const source = file("identity/src/routes/session.ts", 'import { listing } from "../../../catalog/src/domain/listing";\n');
    const result = checkServiceImports([source]);
    expect(result.ok).toBe(false);
    expect(filesOf(result)).toEqual(["identity/src/routes/session.ts"]);
    const web = file("web/src/features/cart/index.ts", "export * from '../../../../orders/src/domain/order';\n");
    expect(filesOf(checkServiceImports([web]))).toEqual(["web/src/features/cart/index.ts"]);
  });

  it("T-ARC-002 contracts and test helpers may be imported", () => {
    const source = file(
      "identity/src/routes/session.ts",
      'import { errorCodes } from "../../../contracts/errors";\nimport { fakeClock } from "../../../tests/helpers/fake-clock";\nimport { x } from "../services/x";\nimport z from "zod";\n',
    );
    expect(checkServiceImports([source]).ok).toBe(true);
  });

  it("T-ARC-003 every service folder has its own manifest and lockfile", () => {
    const missing = makeTree({ "identity/package.json": "{}", "catalog/package.json": "{}", "catalog/package-lock.json": "{}" });
    const result = checkManifests(missing);
    expect(result.ok).toBe(false);
    expect(result.failures.map((f: { file: string }) => f.file)).toEqual(["identity/package-lock.json"]);
    const complete = makeTree({
      "identity/package.json": "{}",
      "identity/package-lock.json": "{}",
      "trust/pyproject.toml": "",
      "trust/requirements.txt": "",
    });
    expect(checkManifests(complete).ok).toBe(true);
    expect(checkManifests(makeTree({ "README.md": "" })).ok).toBe(true);
  });
});

describe("folder organisation (NF-ARC-02)", () => {
  it("T-ARC-004 a file in shared that imports from a feature fails", () => {
    const bad = file("web/src/shared/ui/card.tsx", 'import { Cart } from "../../features/cart";\n');
    expect(filesOf(checkSharedImports([bad]))).toEqual(["web/src/shared/ui/card.tsx"]);
    const alias = file("web/src/shared/lib/x.ts", 'import { a } from "@/features/orders";\n');
    expect(checkSharedImports([alias]).ok).toBe(false);
    const good = file("web/src/shared/ui/card.tsx", 'import { x } from "../lib/x";\n');
    expect(checkSharedImports([good]).ok).toBe(true);
  });

  it("T-ARC-005 files and folders named utils, helpers, misc or common fail", () => {
    for (const name of ["utils", "helpers", "misc", "common"]) {
      const asFile = checkNames(["web/src/shared/lib/" + name + ".ts"]);
      expect(asFile.ok, name).toBe(false);
      const asFolder = checkNames([`catalog/src/${name}/format-price.ts`]);
      expect(asFolder.ok, name).toBe(false);
    }
    expect(checkNames(["web/src/shared/lib/format-price.ts", "catalog/src/services/listing-service.ts"]).ok).toBe(true);
  });
});

describe("code rules", () => {
  it("T-COD-003 any is found in every form and none in clean code", () => {
    const forms = [
      "const a: any = 1;",
      "const b = x as any;",
      "function f(p: any[]) {}",
      "const c: Array<any> = [];",
      "const d: Record<string, any> = {};",
      "const e = <any>x;",
    ];
    for (const text of forms) {
      expect(checkNoAny([file("web/src/a.ts", text)]).ok, text).toBe(false);
    }
    const clean = 'const message = "any value is fine in a string";\n// any comment\nconst many = 1;\n';
    expect(checkNoAny([file("web/src/a.ts", clean)]).ok).toBe(true);
  });

  it("T-COD-003 tsconfig must set strict true", () => {
    expect(checkTsconfigStrict([file("web/tsconfig.json", '{ "compilerOptions": { "strict": true } }')]).ok).toBe(true);
    expect(checkTsconfigStrict([file("web/tsconfig.json", '{ "compilerOptions": { "strict": false } }')]).ok).toBe(false);
    expect(checkTsconfigStrict([file("web/tsconfig.json", '{ "compilerOptions": {} }')]).ok).toBe(false);
  });
});

describe("test layout (NF-TST-01, NF-TST-02)", () => {
  it("T-TST-001 each service and tests/e2e exist when its batch is done", () => {
    const incomplete = makeTree({ "identity/tests/unit/a.test.ts": "", "identity/tests/api/a.test.ts": "" });
    const failed = checkTestFolders(incomplete, ["2.2"]);
    expect(failed.ok).toBe(false);
    expect(failed.failures.map((f: { file: string }) => f.file)).toEqual(["identity/tests/integration"]);
    const complete = makeTree({
      "identity/tests/unit/a.test.ts": "",
      "identity/tests/api/a.test.ts": "",
      "identity/tests/integration/a.test.ts": "",
      "tests/e2e/flow.spec.ts": "",
    });
    expect(checkTestFolders(complete, ["2.2", "9.2"]).ok).toBe(true);
    expect(checkTestFolders(makeTree({ "README.md": "" }), ["9.2"]).failures[0].file).toBe("tests/e2e");
    expect(checkTestFolders(makeTree({ "README.md": "" }), []).ok).toBe(true);
  });

  it("T-TST-001 batches that are done are read from the ticks in SPEC.md", () => {
    const spec = "- [x] K-2.2.1 test (identity): a\n- [x] K-2.2.2 feat (identity): b\n- [x] K-3.2.1 test (catalog): c\n- [ ] K-3.2.2 feat (catalog): d\n";
    expect(doneBatchesFromSpec(spec)).toEqual(["2.2"]);
    expect(checkTestFolders(repoRoot, doneBatchesFromSpec(readRepoFile("SPEC.md"))).failures).toEqual([]);
  });

  it("T-TST-002 fixed sleeps in tests are found", () => {
    const bad: Array<[string, string]> = [
      ["identity/tests/unit/a.test.ts", "await new Promise((r) => setTimeout(r, 500));"],
      ["web/src/a.test.tsx", "await page.waitForTimeout(1000);"],
      ["trust/tests/unit/test_a.py", "import time\ntime.sleep(1)\n"],
      ["tests/e2e/a.spec.ts", "await sleep(200);"],
    ];
    for (const [path, text] of bad) {
      expect(checkNoSleeps([file(path, text)]).ok, path).toBe(false);
    }
    const good = "vi.useFakeTimers();\nvi.advanceTimersByTime(1000);\nawait expect.poll(() => ready).toBe(true);\n";
    expect(checkNoSleeps([file("web/src/a.test.tsx", good)]).ok).toBe(true);
    expect(checkNoSleeps([file("web/src/a.ts", "setTimeout(tick, 5000);")]).ok).toBe(true);
  });
});

describe("configuration and dynamic code (NF-SEC-13, NF-SEC-14)", () => {
  it("T-SEC-024 a literal service URL outside the config folder fails", () => {
    const bad = file("orders/src/services/pricing.ts", 'const url = "http://127.0.0.1:4002/internal/v1/listings";\n');
    expect(filesOf(checkServiceUrls([bad]))).toEqual(["orders/src/services/pricing.ts"]);
    const inConfig = file("orders/src/config/env.ts", 'const fallback = "http://127.0.0.1:4002";\n');
    expect(checkServiceUrls([inConfig]).ok).toBe(true);
    const fromConfig = file("orders/src/services/pricing.ts", "const url = config.catalogUrl;\n");
    expect(checkServiceUrls([fromConfig]).ok).toBe(true);
  });

  it("T-SEC-025 a URL taken from the request object fails", () => {
    const bad = [
      "const target = req.body.callbackUrl;",
      "await fetch(request.query.url);",
      "const r = await fetch(`${req.headers.host}/x`);",
      "const u = new URL(req.params.target);",
    ];
    for (const text of bad) {
      expect(checkRequestUrls([file("catalog/src/routes/a.ts", text)]).ok, text).toBe(false);
    }
    expect(checkRequestUrls([file("catalog/src/routes/a.ts", "const id = req.params.id;")]).ok).toBe(true);
  });

  it("T-SEC-026 eval and new Function fail, each on its own", () => {
    expect(checkDynamicCode([file("web/src/a.ts", "const r = eval(code);")]).ok).toBe(false);
    expect(checkDynamicCode([file("web/src/a.ts", "const f = new Function('a', 'return a');")]).ok).toBe(false);
    expect(checkDynamicCode([file("web/src/a.tsx", "<div dangerouslySetInnerHTML={{ __html: x }} />")]).ok).toBe(false);
    expect(checkDynamicCode([file("web/src/a.ts", 'const text = "eval(x) is only text";\n// new Function\n')]).ok).toBe(true);
  });

  it("T-SEC-027 child_process and a file path built from input fail, each on its own", () => {
    expect(checkShellAndPaths([file("catalog/src/a.ts", 'import { exec } from "node:child_process";')]).ok).toBe(false);
    expect(checkShellAndPaths([file("catalog/src/a.ts", 'const cp = require("child_process");')]).ok).toBe(false);
    expect(checkShellAndPaths([file("catalog/src/a.ts", "fs.readFileSync(req.query.file);")]).ok).toBe(false);
    expect(checkShellAndPaths([file("catalog/src/a.ts", "const p = path.join(root, req.params.name);")]).ok).toBe(false);
    expect(checkShellAndPaths([file("catalog/src/a.ts", 'fs.readFileSync(join(dir, "pictures.json"));')]).ok).toBe(true);
  });
});

describe("repository run", () => {
  it("NF-ARC-01 the real repository passes every boundary check that applies today", () => {
    const result = checkRepository(repoRoot);
    expect(result.failures).toEqual([]);
  });
});
