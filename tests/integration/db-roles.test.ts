import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import path from "node:path";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { repoRoot } from "../helpers/repo-root.js";

// Needs a PostgreSQL server and the psql program. CI provides both (a service container).
// TEST_ADMIN_DATABASE_URL names a superuser connection. Without it every test here fails, none is skipped.
const services = ["identity", "catalog", "community", "orders", "moderation"] as const;
const adminUrl = process.env["TEST_ADMIN_DATABASE_URL"];
const passwords = Object.fromEntries(services.map((s) => [s, randomBytes(16).toString("hex")])) as Record<(typeof services)[number], string>;

function urlFor(role: string, password: string): string {
  if (!adminUrl) throw new Error("TEST_ADMIN_DATABASE_URL is not set");
  const url = new URL(adminUrl);
  url.username = role;
  url.password = password;
  return url.toString();
}

async function withClient<T>(connectionString: string, work: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

beforeAll(() => {
  if (!adminUrl) throw new Error("TEST_ADMIN_DATABASE_URL is not set. These tests need PostgreSQL and psql and are not skipped.");
  const variables = services.flatMap((s) => ["-v", `${s}_password=${passwords[s]}`]);
  execFileSync("psql", [adminUrl, "-v", "ON_ERROR_STOP=1", ...variables, "-f", path.join(repoRoot, "db", "setup.sql")], { stdio: "pipe" });
});

afterAll(async () => {
  if (!adminUrl) return;
  await withClient(adminUrl, async (admin) => {
    for (const service of services) await admin.query(`DROP TABLE IF EXISTS ${service}.probe`);
    await admin.query("DROP TABLE IF EXISTS identity.admin_probe");
  });
});

describe("one schema and one role per service (NF-DAT-01)", () => {
  it("T-DAT-002 five schemas and five service roles exist and no role is a superuser", async () => {
    await withClient(adminUrl ?? "", async (admin) => {
      const schemas = await admin.query<{ nspname: string }>("SELECT nspname FROM pg_namespace WHERE nspname = ANY($1) ORDER BY nspname", [[...services]]);
      expect(schemas.rows.map((r) => r.nspname)).toEqual([...services].sort());
      const roles = await admin.query<{ rolname: string; rolsuper: boolean; rolcreatedb: boolean; rolcreaterole: boolean }>(
        "SELECT rolname, rolsuper, rolcreatedb, rolcreaterole FROM pg_roles WHERE rolname LIKE '%\\_svc' ORDER BY rolname",
      );
      expect(roles.rows.map((r) => r.rolname)).toEqual(services.map((s) => `${s}_svc`).sort());
      for (const role of roles.rows) {
        expect([role.rolsuper, role.rolcreatedb, role.rolcreaterole]).toEqual([false, false, false]);
      }
    });
  });

  it("T-DAT-001 the setup can run twice", () => {
    const variables = services.flatMap((s) => ["-v", `${s}_password=${passwords[s]}`]);
    execFileSync("psql", [adminUrl ?? "", "-v", "ON_ERROR_STOP=1", ...variables, "-f", path.join(repoRoot, "db", "setup.sql")], { stdio: "pipe" });
  });

  it("T-DAT-001 each role works in its own schema and the database refuses it in every other schema", async () => {
    for (const service of services) {
      await withClient(urlFor(`${service}_svc`, passwords[service]), async (client) => {
        await client.query("CREATE TABLE IF NOT EXISTS probe (id integer)");
        await client.query("INSERT INTO probe (id) VALUES (1)");
        await client.query("SELECT count(*) FROM probe");
      });
    }
    for (const service of services) {
      await withClient(urlFor(`${service}_svc`, passwords[service]), async (client) => {
        for (const other of services.filter((s) => s !== service)) {
          await expect(client.query(`SELECT * FROM ${other}.probe`), `${service} reads ${other}`).rejects.toMatchObject({ code: "42501" });
          await expect(client.query(`CREATE TABLE ${other}.stolen (id integer)`), `${service} writes ${other}`).rejects.toMatchObject({ code: "42501" });
        }
        await expect(client.query("CREATE TABLE public.stolen (id integer)")).rejects.toMatchObject({ code: "42501" });
      });
    }
  });

  it("T-DAT-001 the catalog role selecting from an identity table gets a permission error", async () => {
    await withClient(adminUrl ?? "", async (admin) => {
      await admin.query("CREATE TABLE IF NOT EXISTS identity.admin_probe (id integer)");
    });
    await withClient(urlFor("catalog_svc", passwords.catalog), async (client) => {
      await expect(client.query("SELECT * FROM identity.admin_probe")).rejects.toThrow(/permission denied/);
    });
  });
});
