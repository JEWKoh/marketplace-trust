import { describe, expect, it } from "vitest";
import { checkActionsPinned, checkNoSecretsOrDeploy, checkPermissions } from "../../scripts/check-workflows.mjs";
import { readRepoFile } from "../helpers/repo-root.js";

const path = ".github/workflows/e2e.yml";
const text = (): string => readRepoFile(path);
const code = (): string => text().split("\n").filter((line) => !/^\s*#/.test(line)).join("\n");

describe("e2e workflow (NF-DOC-04, NF-TST-04)", () => {
  it("T-DOC-006 uploads the screenshots and metrics.json and has no commit or push step", () => {
    const body = code();
    const uploads = body.match(/uses: actions\/upload-artifact@[0-9a-f]{40}[\s\S]*?(?=\n {6}- |\n\S|$)/g) ?? [];
    expect(uploads.length).toBeGreaterThanOrEqual(2);
    expect(uploads.some((step) => /tests\/e2e\/screenshots/.test(step))).toBe(true);
    expect(uploads.some((step) => /metrics\.json/.test(step))).toBe(true);
    expect(body).not.toMatch(/\bgit\s+(commit|push|add|tag)\b/);
    expect(body).not.toMatch(/\bgh\s+(pr|api|release)\b/);
    expect(body).not.toMatch(/stefanzweifel|git-auto-commit|peter-evans/);
  });

  it("T-DOC-006 reads the repository only, with no secrets and no deploy, and pins every action", () => {
    const file = [{ path, text: text() }];
    expect(checkPermissions(file).failures).toEqual([]);
    expect(checkNoSecretsOrDeploy(file).failures).toEqual([]);
    expect(checkActionsPinned(file).failures).toEqual([]);
    expect(text()).toMatch(/^permissions:\n {2}contents: read\n/m);
  });

  it("T-TST-004 runs on a real PostgreSQL with all seven services and the Playwright specs", () => {
    const body = code();
    expect(body).toMatch(/^ {4}services:\n {6}postgres:\n {8}image: postgres:\d+\.\d+/m);
    for (const service of ["identity", "catalog", "community", "orders", "moderation", "web"]) {
      expect(body, service).toMatch(new RegExp(`cd ${service} && npm run start`));
    }
    // trust.src.main and trust/src/main.py both fail: main.py imports "src.config", so it must run from the trust folder.
    expect(body).toMatch(/\(cd trust && [^\n]*\bpython -m src\.main\b/);
    expect(body).not.toMatch(/python -m trust\.src\.main/);
    expect(body).toMatch(/PYTHONPATH="\$GITHUB_WORKSPACE\/contracts\/trust"/);
    expect(body).toMatch(/MODEL_DIR="\$GITHUB_WORKSPACE\/[^"\n]+"/);
    expect(body).toMatch(/playwright test/);
    expect(body).toMatch(/--project=proof/);
    expect(body).toMatch(/--project=flows/);
    expect(body).not.toMatch(/\bpage\.route\b|msw|nock/);
  });
});
