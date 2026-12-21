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

describe("e2e rate limit between the two projects (D-99)", () => {
  it("T-WEB-007 waits 65 s between the flows project and the proof project, because one client IP shares the 120 per minute catalog limit", () => {
    const body = code();
    const flows = body.search(/--project=flows/);
    const proof = body.search(/--project=proof/);
    const wait = body.search(/^\s*sleep 65\s*$/m);
    expect(flows).toBeGreaterThan(-1);
    expect(wait).toBeGreaterThan(flows);
    expect(wait).toBeLessThan(proof);
    expect(text()).toMatch(/^\s*# [^\n]*120[^\n]*\n\s*sleep 65\s*$/m);
  });
});

describe("e2e failure output (D-97)", () => {
  const config = (): string => readRepoFile("tests/e2e/playwright.config.ts");

  it("T-DOC-006 uploads the Playwright output folder as test-results, also after a failure", () => {
    const uploads = code().match(/uses: actions\/upload-artifact@[0-9a-f]{40}[\s\S]*?(?=\n {6}- |\n\S|$)/g) ?? [];
    const step = uploads.find((candidate) => /name: test-results\b/.test(candidate));
    expect(step).toBeDefined();
    expect(step).toMatch(/uses: actions\/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9/);
    expect(text()).toMatch(/- name: [^\n]*\n {8}if: \$\{\{ !cancelled\(\) \}\}\n {8}uses: actions\/upload-artifact@[0-9a-f]{40} # v[\d.]+\n {8}with:\n {10}name: test-results\n/);
    expect(step).toMatch(/path: tests\/e2e\/test-results\/?\*?\n/);
    expect(step).toMatch(/if-no-files-found: warn/);
  });

  it("T-DOC-006 writes the Playwright output under tests/e2e/test-results and keeps a trace and a screenshot of a failure", () => {
    expect(config()).toMatch(/outputDir: "test-results\/flows"/);
    expect(config()).toMatch(/outputDir: "test-results\/proof"/);
    expect(config()).toMatch(/trace: "retain-on-failure"/);
    expect(config()).toMatch(/screenshot: "only-on-failure"/);
    expect(readRepoFile(".gitignore")).toMatch(/^tests\/e2e\/test-results\/$/m);
    expect(readRepoFile(".gitignore")).toMatch(/^tests\/e2e\/\.auth\/$/m);
  });

  it("T-DOC-006 uploads the service logs folder as service-logs, also after a failure, and never the env file (D-98)", () => {
    const uploads = code().match(/uses: actions\/upload-artifact@[0-9a-f]{40}[\s\S]*?(?=\n {6}- |\n\S|$)/g) ?? [];
    const step = uploads.find((candidate) => /name: service-logs\b/.test(candidate));
    expect(step).toBeDefined();
    expect(step).toMatch(/uses: actions\/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9/);
    expect(text()).toMatch(/- name: [^\n]*\n {8}if: \$\{\{ !cancelled\(\) \}\}\n {8}uses: actions\/upload-artifact@[0-9a-f]{40} # v[\d.]+\n {8}with:\n {10}name: service-logs\n/);
    expect(step).toMatch(/path: \$\{\{ runner\.temp \}\}\/service-logs\n/);
    expect(step).toMatch(/if-no-files-found: warn/);
    // The run time tokens are in $RUNNER_TEMP/e2e.env, one level above the uploaded folder, and the folder only receives the log files.
    expect(step).not.toMatch(/e2e\.env|runner\.temp \}\}\/?\n|\*/);
    expect(code()).toMatch(/env_file="\$RUNNER_TEMP\/e2e\.env"/);
    expect(code()).toMatch(/logs="\$RUNNER_TEMP\/service-logs"/);
    const writes = code().match(/> "\$logs\/[^"]+"/g) ?? [];
    expect(writes.length).toBeGreaterThanOrEqual(7);
    for (const write of writes) expect(write, write).toMatch(/\.log"$/);
    expect(code()).not.toMatch(/> "\$logs\/[^"]*e2e\.env/);
  });

  it("T-WEB-006 stays under the identity limit of 5 sign-ins and 5 sign-ups per minute: one setup run, one worker", () => {
    const body = config();
    expect(body).toMatch(/workers: 1/);
    expect(body).toMatch(/name: "setup"[^\n]*auth\.setup\.ts/);
    expect(body.match(/dependencies: \["setup"\]/g)?.length).toBe(2);
  });

  it("T-WEB-006 keeps one copy of signUp and signInSeeded, in auth-helpers.ts", () => {
    for (const file of ["axe-pages.ts", "catalog-pages.spec.ts", "identity-pages.spec.ts", "inbox-pages.spec.ts", "moderation-pages.spec.ts", "orders-pages.spec.ts", "proof-script.spec.ts", "review-pages.spec.ts"]) {
      expect(readRepoFile(`tests/e2e/${file}`), file).not.toMatch(/function (signUp|signInSeeded)\b/);
    }
    expect(readRepoFile("tests/e2e/auth-helpers.ts")).toMatch(/export async function signUp\b/);
    expect(readRepoFile("tests/e2e/auth-helpers.ts")).toMatch(/export async function signInSeeded\b/);
  });

  it("T-WEB-023 no e2e file opens a second browser context without the project baseURL (D-101)", () => {
    for (const file of ["axe-pages.ts", "moderation-pages.spec.ts", "proof-script.spec.ts", "proof-helpers.ts"]) {
      expect(readRepoFile(`tests/e2e/${file}`), file).not.toMatch(/browser\.(newContext|newPage)\(/);
    }
    expect(readRepoFile("tests/e2e/page-helpers.ts")).toMatch(/baseURL: test\.info\(\)\.project\.use\.baseURL/);
  });

  it("T-WEB-023 makes its own queue item, so the seeded item stays for proof step 6 (D-101)", () => {
    expect(readRepoFile("tests/e2e/auth-helpers.ts")).toMatch(/buyer2@example\.test/);
    const test023 = readRepoFile("tests/e2e/moderation-pages.spec.ts").split("T-WEB-025")[0] ?? "";
    expect(test023).toMatch(/Send review/);
    expect(test023).not.toMatch(/rows\.first\(\)\.getByRole\("button", \{ name: "Approve" \}\)/);
    expect(test023).toMatch(/hasText: text/);
  });
});
