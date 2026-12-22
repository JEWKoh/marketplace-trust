import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  checkActionsPinned,
  checkAuditSteps,
  checkNoAutoFix,
  checkNoSecretsOrDeploy,
  checkPermissions,
  checkPipelineJobs,
  collectWorkflowFiles,
  listJobs,
  requiredAuditTargets,
} from "../../scripts/check-workflows.mjs";
import { readRepoFile, repoRoot } from "../helpers/repo-root.js";
import { makeTree, removeTrees } from "../helpers/temp-tree.js";

afterEach(removeTrees);

const SHA = "3d3c42e5aac5ba805825da76410c181273ba90b1";
const workflow = (body: string): { path: string; text: string } => ({ path: ".github/workflows/x.yml", text: body });
const ciText = (): string => readRepoFile(".github/workflows/ci.yml");

describe("CI hygiene (NF-CI-01)", () => {
  it("T-CI-001 an action pinned to a tag fails and a full commit SHA passes", () => {
    const tag = workflow(`jobs:\n  a:\n    steps:\n      - uses: actions/checkout@v4\n`);
    const result = checkActionsPinned([tag]);
    expect(result.ok).toBe(false);
    expect(result.failures[0]?.file).toBe(".github/workflows/x.yml");
    const branch = workflow(`      - uses: actions/setup-node@main\n`);
    expect(checkActionsPinned([branch]).ok).toBe(false);
    const pinned = workflow(`      - uses: actions/checkout@${SHA} # v7.0.1\n      - uses: ./local-action\n`);
    expect(checkActionsPinned([pinned]).ok).toBe(true);
  });

  it("T-CI-001 every action in the real workflows is pinned", () => {
    const files = collectWorkflowFiles(repoRoot).filter((f: { path: string }) => f.path.startsWith(".github/workflows/"));
    expect(files.length).toBeGreaterThan(0);
    expect(checkActionsPinned(files).failures).toEqual([]);
  });

  it("T-CI-002 contents is read at the top level and nothing has write access", () => {
    expect(checkPermissions([workflow("name: x\non: push\npermissions:\n  contents: read\njobs:\n  a:\n    steps: []\n")]).ok).toBe(true);
    expect(checkPermissions([workflow("name: x\njobs:\n  a:\n    steps: []\n")]).ok).toBe(false);
    expect(checkPermissions([workflow("permissions:\n  contents: write\njobs: {}\n")]).ok).toBe(false);
    expect(checkPermissions([workflow("permissions:\n  contents: read\njobs:\n  a:\n    permissions:\n      pull-requests: write\n")]).ok).toBe(false);
    expect(checkPermissions([workflow("permissions: write-all\njobs: {}\n")]).ok).toBe(false);
  });

  it("T-CI-002 the real workflows request contents read only", () => {
    const files = collectWorkflowFiles(repoRoot).filter((f: { path: string }) => f.path.startsWith(".github/workflows/"));
    expect(checkPermissions(files).failures).toEqual([]);
    expect(ciText()).toMatch(/^permissions:\n {2}contents: read\n/m);
  });

  it("T-CI-001 secrets and deploy steps are refused", () => {
    expect(checkNoSecretsOrDeploy([workflow("      - run: echo ${{ secrets.TOKEN }}\n")]).ok).toBe(false);
    expect(checkNoSecretsOrDeploy([workflow("  deploy:\n    runs-on: ubuntu-24.04\n")]).ok).toBe(false);
    expect(checkNoSecretsOrDeploy([workflow("      - run: npm test\n")]).ok).toBe(true);
    const files = collectWorkflowFiles(repoRoot).filter((f: { path: string }) => f.path.startsWith(".github/workflows/"));
    expect(checkNoSecretsOrDeploy(files).failures).toEqual([]);
  });
});

/** Steps of one job as { name, run, dir } in file order. */
function jobSteps(text: string, job: string): Array<{ name: string; run: string; dir: string }> {
  const start = text.search(new RegExp(`^  ${job}:\\n`, "m"));
  const rest = text.slice(start + 1);
  const next = rest.search(/^  [a-z-]+:\n/m);
  const body = next === -1 ? rest : rest.slice(0, next);
  return body
    .split(/^ {6}- /m)
    .slice(1)
    .map((block) => ({
      name: /^name: (.*)$/m.exec(block)?.[1] ?? "",
      run: /^ {8}run: ([\s\S]*?)(?=^ {8}\S|(?![\s\S]))/m.exec(block)?.[1] ?? "",
      dir: /^ {8}working-directory: (.*)$/m.exec(block)?.[1] ?? ".",
    }));
}

/** Package folders (own package.json) whose sources a root test file imports. */
function importedPackageFolders(): string[] {
  const found = new Set<string>();
  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(path.join(repoRoot, dir), { withFileTypes: true })) {
      const rel = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(rel);
      else if (entry.name.endsWith(".ts")) {
        const text = fs.readFileSync(path.join(repoRoot, rel), "utf8");
        for (const m of text.matchAll(/^(?:import|export|\})[^\n]*\bfrom\s+"(?:\.\.\/)+([A-Za-z0-9_-]+)\//gm)) {
          const folder = m[1] as string;
          if (fs.existsSync(path.join(repoRoot, folder, "package.json"))) found.add(folder);
        }
      }
    }
  };
  walk("tests");
  return [...found].sort();
}

describe("CI step order (D-88)", () => {
  it("T-CI-004 root tests import the service sources of at least catalog, community and moderation", () => {
    expect(importedPackageFolders()).toEqual(expect.arrayContaining(["catalog", "community", "moderation"]));
  });

  const orderFailures = (text: string, folders: string[]): string[] => {
    const steps = jobSteps(text, "build");
    const typecheck = steps.findIndex((s) => s.dir === "." && /npm run typecheck/.test(s.run));
    if (typecheck === -1) return ["no root typecheck step in build"];
    const failures: string[] = [];
    for (const folder of folders) {
      const install = steps.findIndex((s) => s.dir === folder && /npm ci --ignore-scripts/.test(s.run));
      if (install === -1) failures.push(`${folder}: no install step in build`);
      else if (typecheck < install) failures.push(`${folder}: root typecheck comes before its install`);
    }
    return failures;
  };

  it("T-CI-004 the root type-check runs after the npm ci of every package folder a root test imports", () => {
    expect(orderFailures(ciText(), importedPackageFolders())).toEqual([]);
  });

  it("T-CI-004 the order check fails when the root type-check comes first", () => {
    const step = (name: string, run: string, dir?: string): string =>
      `      - name: ${name}\n        run: ${run}\n${dir ? `        working-directory: ${dir}\n` : ""}`;
    const wrong = `jobs:\n  build:\n    steps:\n${step("T", "npm run typecheck")}${step("I", "npm ci --ignore-scripts", "catalog")}`;
    const right = `jobs:\n  build:\n    steps:\n${step("I", "npm ci --ignore-scripts", "catalog")}${step("T", "npm run typecheck")}`;
    expect(orderFailures(wrong, ["catalog"])).toHaveLength(1);
    expect(orderFailures(right, ["catalog"])).toEqual([]);
  });
});

describe("CI jobs (NF-CI-02)", () => {
  it("T-CI-003 build, test, audit and secret-scan jobs exist", () => {
    const text = ciText();
    expect(listJobs(text)).toEqual(expect.arrayContaining(["build", "test", "audit", "secret-scan"]));
    expect(checkPipelineJobs(text).failures).toEqual([]);
  });

  it("T-CI-003 a workflow without the audit job fails", () => {
    const result = checkPipelineJobs("jobs:\n  build:\n    steps: []\n  test:\n    steps: []\n  secret-scan:\n    steps: []\n");
    expect(result.ok).toBe(false);
    expect(result.failures.join(" ")).toMatch(/audit/);
  });

  it("T-CI-003 the test job runs against a PostgreSQL 18.7 service container and the checks run on pull requests", () => {
    const text = ciText();
    expect(text).toMatch(/image: postgres:18\.7\b/);
    expect(text).toMatch(/pull_request/);
    expect(text).toMatch(/npm run test:unit/);
    expect(text).toMatch(/npm run test:integration/);
    expect(text).toMatch(/npm run typecheck/);
  });
});

describe("no automatic fix and scan results (NF-SEC-16)", () => {
  it("T-SEC-030 npm audit fix, npm update and dependency bots are found", () => {
    const cases: Array<[string, string]> = [
      ["a.yml", "      - run: npm audit fix"],
      ["b.yml", "      - run: npm update"],
      ["c.yml", "      - run: npm audit fix --force"],
      ["d.yml", "      - uses: dependabot/fetch-metadata@abc"],
      ["e.yml", "      - run: pip-audit --fix -r requirements.txt"],
      [".github/dependabot.yml", "version: 2\n"],
      ["f.sh", "npx npm-check-updates -u"],
    ];
    for (const [file, text] of cases) {
      expect(checkNoAutoFix([{ path: file, text }]).ok, file).toBe(false);
    }
    expect(checkNoAutoFix([{ path: "ok.yml", text: "      - run: npm ci\n      - run: npm audit --json\n" }]).ok).toBe(true);
  });

  it("T-SEC-030 no workflow or script in this repository fixes or upgrades packages", () => {
    expect(checkNoAutoFix(collectWorkflowFiles(repoRoot)).failures).toEqual([]);
  });

  it("T-SEC-031 an audit step is required for each package and its output must stay in the log", () => {
    const base = (extra: string): string =>
      `jobs:\n  audit:\n    steps:\n      - name: audit root\n        run: npm audit --json | tee audit.json\n${extra}`;
    const targets = [{ type: "npm", dir: "." }, { type: "npm", dir: "identity" }];
    const missing = checkAuditSteps(base(""), targets);
    expect(missing.ok).toBe(false);
    expect(missing.failures.join(" ")).toMatch(/identity/);
    const present = base("      - name: audit identity\n        working-directory: identity\n        run: npm audit --json | tee audit.json\n");
    expect(checkAuditSteps(present, targets).ok).toBe(true);
    const hidden = base("      - name: audit identity\n        working-directory: identity\n        run: npm audit --json > /dev/null\n");
    expect(checkAuditSteps(hidden, targets).ok).toBe(false);
    const ignored = base("      - name: audit identity\n        working-directory: identity\n        continue-on-error: true\n        run: npm audit\n");
    expect(checkAuditSteps(ignored, targets).ok).toBe(false);
    const pip = checkAuditSteps(base(""), [{ type: "pip", file: "trust/requirements.txt" }]);
    expect(pip.ok).toBe(false);
  });

  it("T-SEC-031 the real CI workflow has an audit step for every package that exists", () => {
    const targets = requiredAuditTargets(repoRoot);
    expect(targets).toEqual(expect.arrayContaining([{ type: "npm", dir: "." }, { type: "pip", file: "contracts/requirements.txt" }]));
    expect(checkAuditSteps(ciText(), targets).failures).toEqual([]);
  });

  it("T-SEC-031 audit targets follow the folders that exist", () => {
    const root = makeTree({
      "package.json": "{}",
      "identity/package.json": "{}",
      "catalog/README.md": "",
      "trust/requirements.txt": "",
      "contracts/requirements.txt": "",
    });
    expect(fs.existsSync(path.join(root, "identity"))).toBe(true);
    expect(requiredAuditTargets(root)).toEqual([
      { type: "npm", dir: "." },
      { type: "npm", dir: "identity" },
      { type: "pip", file: "contracts/requirements.txt" },
      { type: "pip", file: "trust/requirements.txt" },
    ]);
  });
});

describe("train.yml fraud step (K-9.3.7, D-106)", () => {
  const NAME = "Train the synthetic fraud model, add it to metrics.json and check parity";
  const trainJob = (): string => {
    const text = readRepoFile(".github/workflows/train.yml");
    const start = text.indexOf("\n  train:\n");
    const end = text.indexOf("\n  publish-models:\n");
    return text.slice(start, end);
  };

  it("T-CI-006 the fraud step is in the job train, after the text training step and before the uploads", () => {
    const train = trainJob();
    const text = train.indexOf("- name: Download, check, train, write metrics.json and check parity");
    const fraud = train.indexOf(`- name: ${NAME}`);
    const firstUpload = train.indexOf("uses: actions/upload-artifact@");
    expect(text).toBeGreaterThan(-1);
    expect(fraud).toBeGreaterThan(text);
    expect(fraud).toBeLessThan(firstUpload);
  });

  it("T-CI-006 the fraud step is skipped for record_checksums and runs training.fraud_pipeline with the two paths", () => {
    const train = trainJob();
    const start = train.indexOf(`- name: ${NAME}`);
    const next = train.indexOf("\n      - name:", start + 1);
    const step = train.slice(start, next);
    expect(step).toContain("if: ${{ !inputs.record_checksums }}");
    expect(step).toContain("working-directory: trust");
    expect(step).toContain(
      'python -m training.fraud_pipeline --models-dir "$RUNNER_TEMP/trust-out/models" --metrics "$RUNNER_TEMP/trust-out/metrics.json"',
    );
    expect(step).not.toMatch(/uses:|secrets\.|permissions:|curl|wget/);
  });
});
