import { spawnSync } from "node:child_process";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkEnvPlaceholders, checkNoPublicTokenVariables, scanFiles } from "../../scripts/secret-scan.mjs";
import { readRepoFile, repoRoot } from "../helpers/repo-root.js";
import { makeTree, removeTrees } from "../helpers/temp-tree.js";

afterEach(removeTrees);

const script = path.join(repoRoot, "scripts", "secret-scan.mjs");

// Planted values are built at run time so that this file holds no token-shaped text.
const plantedGithubToken = (): string => "gh" + "p_" + "a1B2c3D4e5F6g7H8i9J0".repeat(2);
const plantedAssignment = (): string => "TOKEN_WEB_TO_CATALOG" + "=" + "x7Qp".repeat(10);

describe("secret scan (NF-SEC-09)", () => {
  it("T-SEC-016 a planted token makes the scan exit with failure and name the file", () => {
    const root = makeTree({
      "src/clean.ts": "export const a = 1;\n",
      "config/leaked.txt": `token is ${plantedGithubToken()}\n`,
    });
    const run = spawnSync("node", [script, root], { encoding: "utf8" });
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("config/leaked.txt");
    expect(run.stdout).not.toContain("src/clean.ts");
    expect(run.stdout).not.toContain(plantedGithubToken());
  });

  it("T-SEC-016 assignments, private keys and database passwords are found", () => {
    const privateKey = "-----BEGIN " + "RSA PRIVATE KEY-----\nabc\n-----END RSA PRIVATE KEY-----\n";
    const files = [
      { path: "a.env", text: plantedAssignment() + "\n" },
      { path: "b.pem", text: privateKey },
      { path: "c.txt", text: "DATABASE_URL=postgresql://identity_svc:" + "s3cr3tPassw0rdValue" + "@127.0.0.1:5432/marketplace\n" },
      { path: "d.ts", text: 'const password = "' + "Zk8Lm2Qr7Vx4Tn9Bw3Yc6Hd" + '";\n' },
    ];
    const result = scanFiles(files);
    expect(result.ok).toBe(false);
    expect(result.findings.map((f: { file: string }) => f.file).sort()).toEqual(["a.env", "b.pem", "c.txt", "d.ts"]);
  });

  it("T-SEC-016 placeholders and references are not secrets", () => {
    const text = [
      "TOKEN_WEB_TO_IDENTITY=CHANGE_ME",
      "DATABASE_URL=postgresql://identity_svc:CHANGE_ME@127.0.0.1:5432/marketplace",
      "const token = process.env.TOKEN_WEB_TO_CATALOG;",
      "TOKEN_X: ${{ env.GENERATED }}",
      "BETTER_AUTH_SECRET=CHANGE_ME_AT_LEAST_32_CHARACTERS_LONG",
    ].join("\n");
    expect(scanFiles([{ path: "ok.txt", text }]).ok).toBe(true);
  });
});

describe("tokens live only in the environment (NF-ZT-07)", () => {
  it("T-ZT-014 .env.example holds placeholders only", () => {
    expect(checkEnvPlaceholders(readRepoFile(".env.example")).failures).toEqual([]);
  });

  it("T-ZT-014 a real-looking value in a token, secret or password variable fails", () => {
    const text = [
      "HOST=127.0.0.1",
      "TOKEN_WEB_TO_IDENTITY=CHANGE_ME",
      "TOKEN_WEB_TO_CATALOG=" + "x7Qp".repeat(10),
      "SEED_PASSWORD=hunter2hunter2",
      "DATABASE_URL=postgresql://identity_svc:realpassword@127.0.0.1:5432/marketplace",
    ].join("\n");
    const result = checkEnvPlaceholders(text);
    expect(result.ok).toBe(false);
    expect(result.failures.map((f: { key: string }) => f.key)).toEqual(["TOKEN_WEB_TO_CATALOG", "SEED_PASSWORD", "DATABASE_URL"]);
  });

  it("T-ZT-014 .env.example names all 21 service tokens from SPEC.md section 6.3 and the other variables of section 15", () => {
    const names = [...readRepoFile("SPEC.md").matchAll(/^\| `(TOKEN_[A-Z_]+)` \|/gm)].map((m) => m[1]);
    expect(names).toHaveLength(21);
    const example = readRepoFile(".env.example");
    for (const name of names) expect(example, name).toMatch(new RegExp(`^${name}=CHANGE_ME`, "m"));
    for (const name of ["HOST", "DATABASE_URL", "BETTER_AUTH_SECRET", "BETTER_AUTH_URL", "WEB_ORIGIN", "SEED_PASSWORD", "MODEL_DIR"]) {
      expect(example, name).toMatch(new RegExp(`^${name}=`, "m"));
    }
    for (const service of ["IDENTITY", "CATALOG", "COMMUNITY", "ORDERS", "MODERATION", "TRUST"]) {
      expect(example, service).toMatch(new RegExp(`^${service}_URL=http://127\\.0\\.0\\.1:400[1-6]$`, "m"));
    }
  });

  it("T-ZT-015 a token in a NEXT_PUBLIC variable fails in web source and in environment files", () => {
    const publicName = "NEXT_" + "PUBLIC_" + "TOKEN_WEB_TO_CATALOG";
    const files = [
      { path: "web/src/server/clients/catalog.ts", text: `const t = process.env.${publicName};\n` },
      { path: ".env.local", text: `${publicName}=CHANGE_ME\n` },
      { path: "web/next.config.mjs", text: "export default { env: { NEXT_" + "PUBLIC_API_SECRET: 'x' } };\n" },
    ];
    const result = checkNoPublicTokenVariables(files);
    expect(result.ok).toBe(false);
    expect(result.failures.map((f: { file: string }) => f.file)).toEqual([
      "web/src/server/clients/catalog.ts",
      ".env.local",
      "web/next.config.mjs",
    ]);
  });

  it("T-ZT-015 harmless public variables pass", () => {
    const text = "const origin = process.env.NEXT_" + "PUBLIC_SITE_NAME;\n";
    expect(checkNoPublicTokenVariables([{ path: "web/src/a.ts", text }]).ok).toBe(true);
  });
});
