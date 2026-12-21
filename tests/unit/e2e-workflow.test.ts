import { describe, expect, it } from "vitest";
import { checkActionsPinned, checkNoSecretsOrDeploy, checkPermissions } from "../../scripts/check-workflows.mjs";
import { readRepoFile } from "../helpers/repo-root.js";

const path = ".github/workflows/e2e.yml";
const text = (): string => readRepoFile(path);
const code = (): string => text().split("\n").filter((line) => !/^\s*#/.test(line)).join("\n");

/** The text of the job `e2e`, up to the next job. */
const e2eJob = (): string => /^ {2}e2e:\n[\s\S]*?(?=^ {2}commit-proof:\n|(?![\s\S]))/m.exec(code())?.[0] ?? "";
const proofJob = (): string => /^ {2}commit-proof:\n[\s\S]*$/m.exec(code())?.[0] ?? "";

describe("e2e workflow (NF-DOC-04, NF-TST-04)", () => {
  it("T-DOC-006 uploads the screenshots and metrics.json, and only the job commit-proof commits or pushes", () => {
    const body = e2eJob();
    expect(code()).toContain("commit-proof:");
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

describe("optional commit of the proof files (K-9.2.7, D-104)", () => {
  it("T-DOC-006 has a boolean input commit_proof that is false by default", () => {
    expect(text()).toMatch(/^on:\n {2}workflow_dispatch:\n {4}inputs:\n {6}commit_proof:\n {8}description: [^\n]*\n {8}type: boolean\n {8}default: false\n/m);
    expect(text()).toMatch(/commit_proof:[\s\S]*description: [^\n]*proof-run-[^\n]*main/);
  });

  it("T-DOC-006 the job commit-proof needs e2e and runs only when commit_proof is true", () => {
    const job = proofJob();
    expect(job).toMatch(/^ {4}needs: e2e\n/m);
    expect(job).toMatch(/^ {4}if: \$\{\{ inputs\.commit_proof \}\}\n/m);
    expect(job).toMatch(/^ {4}runs-on: ubuntu-24\.04\n/m);
    expect(e2eJob()).not.toMatch(/inputs\.commit_proof/);
  });

  it("T-DOC-006 only commit-proof holds contents write, and the top level stays read", () => {
    expect(text()).toMatch(/^permissions:\n {2}contents: read\n/m);
    expect(proofJob()).toMatch(/^ {4}permissions:\n {6}contents: write\n/m);
    expect(code().match(/: write\b/g)?.length).toBe(1);
    expect(e2eJob()).not.toMatch(/\bwrite\b/);
  });

  it("T-DOC-006 the e2e job has no git commit, push, add, tag or branch command", () => {
    expect(e2eJob()).not.toMatch(/\bgit\s+(commit|push|add|tag|checkout|config)\b/);
    expect(code()).not.toMatch(/\bgh\s+(pr|api|release)\b/);
    expect(code()).not.toMatch(/stefanzweifel|git-auto-commit|peter-evans/);
  });

  it("T-DOC-006 commit-proof makes the branch proof-run-<run id> and refuses main", () => {
    const job = proofJob();
    expect(job).toMatch(/BRANCH="proof-run-\$\{\{ github\.run_id \}\}"/);
    expect(job).toMatch(/if \[ "\$BRANCH" = "main" \]/);
    expect(job).toMatch(/git checkout -b "\$BRANCH"/);
  });

  it("T-DOC-006 commit-proof copies only the png files, proof-report.json and metrics.json", () => {
    const job = proofJob();
    const copies = job.match(/^\s*cp .*$/gm) ?? [];
    expect(copies).toEqual([
      '          cp "$RUNNER_TEMP"/proof-in/screenshots/*.png docs/proof/screenshots/',
      '          cp "$RUNNER_TEMP/proof-in/screenshots/proof-report.json" docs/proof/screenshots/',
      '          cp "$RUNNER_TEMP/proof-in/metrics/metrics.json" docs/proof/metrics.json',
    ]);
    expect(job).not.toMatch(/e2e\.env|service-logs|test-results|git add (-A|\.)/);
    expect(job).toMatch(/git add docs\/proof\n/);
    expect(job).toMatch(/name: screenshots\n[^\n]*path: \$\{\{ runner\.temp \}\}\/proof-in\/screenshots/);
    expect(job).toMatch(/name: metrics\n[^\n]*path: \$\{\{ runner\.temp \}\}\/proof-in\/metrics/);
  });

  it("T-DOC-006 commit-proof commits as github-actions[bot] with the run id in the message", () => {
    const job = proofJob();
    expect(job).toMatch(/git config user\.name "github-actions\[bot\]"/);
    expect(job).toMatch(/git config user\.email "41898282\+github-actions\[bot\]@users\.noreply\.github\.com"/);
    expect(job).toMatch(/git commit -m "docs\(proof\): proof files from e2e run \$\{\{ github\.run_id \}\}"/);
  });

  it("T-DOC-006 the only push in commit-proof is git push origin \"$BRANCH\", never forced, never main", () => {
    const pushes = code().match(/\bgit\s+push\b.*$/gm) ?? [];
    expect(pushes).toEqual(['git push origin "$BRANCH"']);
    expect(code()).not.toMatch(/--force|--force-with-lease|\+refs|git push [^\n]*main/);
  });

  it("T-DOC-006 commit-proof prints no secret and uses no secrets context or token echo", () => {
    const job = proofJob();
    expect(job).not.toMatch(/\$\{\{\s*secrets\./);
    expect(job).not.toMatch(/\becho\b[^\n]*(token|secret|password|TOKEN_|DB_URL)/i);
    expect(job).not.toMatch(/\b(printenv|env)\b\s*$/m);
    expect(job).not.toMatch(/set -x|\bcat\b[^\n]*\.env/);
  });

  it("T-DOC-006 commit-proof uses only actions already pinned in the repository (train.yml)", () => {
    const uses = [...proofJob().matchAll(/uses: (\S+) # (\S+)/g)].map((m) => `${m[1]} # ${m[2]}`);
    expect(uses).toEqual([
      "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1",
      "actions/download-artifact@37930b1c2abaa49bbe596cd826c3c89aef350131 # v7.0.0",
      "actions/download-artifact@37930b1c2abaa49bbe596cd826c3c89aef350131 # v7.0.0",
    ]);
    const train = readRepoFile(".github/workflows/train.yml");
    for (const used of uses) expect(train).toContain(used.replace(" # ", " # "));
  });
});
