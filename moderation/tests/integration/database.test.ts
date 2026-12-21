import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runMigrations } from "../../src/migrate.js";
import { PgQueueRepository } from "../../src/repositories/pg-queue-repository.js";
import { queueStoreSuite } from "../helpers/queue-store-suite.js";

// Needs a PostgreSQL server. CI provides one (a service container).
// TEST_ADMIN_DATABASE_URL names a superuser connection. Without it every test here fails, none is skipped.
const adminUrl = process.env["TEST_ADMIN_DATABASE_URL"];
const migrationsDir = path.resolve(import.meta.dirname, "..", "..", "migrations");
const schemas: string[] = [];
const roles: string[] = [];

function newSchema(): string {
  const name = `moderation_test_${randomBytes(6).toString("hex")}`;
  schemas.push(name);
  return name;
}

async function adminClient(): Promise<pg.Client> {
  if (!adminUrl) throw new Error("TEST_ADMIN_DATABASE_URL is not set. These tests need PostgreSQL and are not skipped.");
  const client = new pg.Client({ connectionString: adminUrl });
  await client.connect();
  return client;
}

async function migratedSchema(): Promise<string> {
  const schema = newSchema();
  const admin = await adminClient();
  try {
    await admin.query(`CREATE SCHEMA "${schema}"`);
    await runMigrations(admin, { directory: migrationsDir, schema });
  } finally {
    await admin.end();
  }
  return schema;
}

beforeAll(() => {
  if (!adminUrl) throw new Error("TEST_ADMIN_DATABASE_URL is not set. These tests need PostgreSQL and are not skipped.");
});

afterAll(async () => {
  if (!adminUrl || (schemas.length === 0 && roles.length === 0)) return;
  const client = await adminClient();
  try {
    for (const name of schemas) await client.query(`DROP SCHEMA IF EXISTS "${name}" CASCADE`);
    for (const name of roles) await client.query(`DROP ROLE IF EXISTS "${name}"`);
  } finally {
    await client.end();
  }
});

function tempMigrations(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "moderation-migrations-"));
  for (const [name, sql] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), sql);
  return dir;
}

describe("migration runner (NF-DAT-03)", () => {
  it("T-DAT-005: [moderation] files apply in order and are recorded with a checksum", async () => {
    const schema = newSchema();
    const client = await adminClient();
    try {
      await client.query(`CREATE SCHEMA "${schema}"`);
      const directory = tempMigrations({
        "002_second.sql": "CREATE TABLE second_table (id integer PRIMARY KEY, first_id integer NOT NULL REFERENCES first_table (id));",
        "001_first.sql": "CREATE TABLE first_table (id integer PRIMARY KEY);",
      });
      expect(await runMigrations(client, { directory, schema })).toEqual(["001_first.sql", "002_second.sql"]);
      const rows = await client.query<{ version: string; checksum: string }>(`SELECT version, checksum FROM "${schema}".schema_migrations ORDER BY version`);
      expect(rows.rows.map((r) => r.version)).toEqual(["001_first.sql", "002_second.sql"]);
      const sha = createHash("sha256").update(fs.readFileSync(path.join(directory, "001_first.sql"))).digest("hex");
      expect(rows.rows[0]?.checksum).toBe(sha);
      expect(await runMigrations(client, { directory, schema })).toEqual([]);
    } finally {
      await client.end();
    }
  });

  it("T-DAT-006: [moderation] a changed applied file stops the run and applies nothing", async () => {
    const schema = newSchema();
    const client = await adminClient();
    try {
      await client.query(`CREATE SCHEMA "${schema}"`);
      const directory = tempMigrations({ "001_first.sql": "CREATE TABLE first_table (id integer PRIMARY KEY);" });
      await runMigrations(client, { directory, schema });
      fs.writeFileSync(path.join(directory, "001_first.sql"), "CREATE TABLE first_table (id integer PRIMARY KEY, extra text);");
      fs.writeFileSync(path.join(directory, "002_next.sql"), "CREATE TABLE next_table (id integer PRIMARY KEY);");
      await expect(runMigrations(client, { directory, schema })).rejects.toThrow(/001_first\.sql/);
      const tables = await client.query<{ table_name: string }>("SELECT table_name FROM information_schema.tables WHERE table_schema = $1", [schema]);
      expect(tables.rows.map((r) => r.table_name)).not.toContain("next_table");
      const applied = await client.query(`SELECT version FROM "${schema}".schema_migrations`);
      expect(applied.rows).toHaveLength(1);
    } finally {
      await client.end();
    }
  });

  it("T-DAT-005: [moderation] the moderation migration creates queue_items and audit_log with their checks and one item per source", async () => {
    const schema = await migratedSchema();
    const client = await adminClient();
    try {
      const tables = await client.query<{ table_name: string }>("SELECT table_name FROM information_schema.tables WHERE table_schema = $1 AND table_name <> 'schema_migrations' ORDER BY table_name", [schema]);
      expect(tables.rows.map((r) => r.table_name)).toEqual(["audit_log", "queue_items"]);
      const insert = (overrides: { id?: string; source?: string; priority?: string; text?: string; status?: string; owner?: string } = {}): Promise<unknown> =>
        client.query(
          `INSERT INTO "${schema}".queue_items (id, source_service, source_type, source_id, owner_status, priority, status, text_copy, reason)
           VALUES ($1, 'catalog', 'listing', $2, $3, $4, $5, $6, 'spam_model')`,
          [overrides.id ?? "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e", overrides.source ?? "7c1d9e22-4b6f-4a58-8d0e-1f2a3b4c5d6e", overrides.owner ?? "held", overrides.priority ?? "normal", overrides.status ?? "open", overrides.text ?? "Held text"],
        );
      await expect(insert({ text: "" })).rejects.toThrow();
      await expect(insert({ text: "a".repeat(2001) })).rejects.toThrow();
      await expect(insert({ priority: "urgent" })).rejects.toThrow();
      await expect(insert({ owner: "pending" })).rejects.toThrow();
      await expect(insert({ status: "closed" })).rejects.toThrow();
      await expect(insert({ status: "approved" })).rejects.toThrow();
      await expect(insert({ text: "a".repeat(2000) })).resolves.toBeDefined();
      await expect(insert({ id: "4f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e" })).rejects.toThrow(/unique|duplicate/i);
      await expect(insert({ id: "4f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e", source: "8c1d9e22-4b6f-4a58-8d0e-1f2a3b4c5d6e" })).resolves.toBeDefined();
      await expect(client.query(`INSERT INTO "${schema}".audit_log (actor_user_id, actor_name, action, item_id, decision, outcome) VALUES ('m', 'M', 'decide', '5f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e', 'approve', 'published')`)).rejects.toThrow(/foreign key/i);
    } finally {
      await client.end();
    }
  });
});

describe("the audit log is append-only (F-MOD-04 R2)", () => {
  it("T-MOD-012: [moderation] the role that owns the schema can insert and read audit entries but UPDATE and DELETE fail with a permission error", async () => {
    if (!adminUrl) throw new Error("TEST_ADMIN_DATABASE_URL is not set");
    const role = `moderation_test_role_${randomBytes(5).toString("hex")}`;
    const password = randomBytes(16).toString("hex");
    const schema = newSchema();
    roles.push(role);
    const admin = await adminClient();
    try {
      await admin.query(`CREATE ROLE "${role}" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD '${password}'`);
      await admin.query(`CREATE SCHEMA "${schema}" AUTHORIZATION "${role}"`);
    } finally {
      await admin.end();
    }
    const url = new URL(adminUrl);
    url.username = role;
    url.password = password;
    const client = new pg.Client({ connectionString: url.toString() });
    await client.connect();
    try {
      await runMigrations(client, { directory: migrationsDir, schema });
      await client.query("INSERT INTO queue_items (id, source_service, source_type, source_id, owner_status, priority, text_copy, reason) VALUES ('3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e', 'catalog', 'listing', '7c1d9e22-4b6f-4a58-8d0e-1f2a3b4c5d6e', 'held', 'normal', 'text', 'spam_model')");
      await client.query("INSERT INTO audit_log (actor_user_id, actor_name, action, item_id, decision, outcome) VALUES ('m1', 'Mona', 'decide', '3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e', 'approve', 'published')");
      expect((await client.query("SELECT actor_name FROM audit_log")).rows).toEqual([{ actor_name: "Mona" }]);
      await expect(client.query("UPDATE audit_log SET actor_name = 'Mallory'")).rejects.toThrow(/permission denied/i);
      await expect(client.query("DELETE FROM audit_log")).rejects.toThrow(/permission denied/i);
      await expect(client.query("TRUNCATE audit_log")).rejects.toThrow(/permission denied/i);
      expect((await client.query("SELECT actor_name FROM audit_log")).rows).toEqual([{ actor_name: "Mona" }]);
    } finally {
      await client.end();
    }
  });
});

let pool: pg.Pool | undefined;

queueStoreSuite("PostgreSQL", async () => {
  const schema = await migratedSchema();
  await pool?.end();
  pool = new pg.Pool({ connectionString: adminUrl, options: `-c search_path=${schema}` });
  return new PgQueueRepository(pool);
});

afterAll(async () => {
  await pool?.end();
});
