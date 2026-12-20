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
