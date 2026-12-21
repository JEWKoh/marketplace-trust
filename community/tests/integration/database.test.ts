import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runMigrations } from "../../src/migrate.js";
import { PgMessageRepository } from "../../src/repositories/pg-message-repository.js";
import { PgReviewRepository } from "../../src/repositories/pg-review-repository.js";
import { messageStoreSuite } from "../helpers/message-store-suite.js";
import { reviewStoreSuite } from "../helpers/review-store-suite.js";
import { assembleApp } from "../helpers/test-app.js";

// Needs a PostgreSQL server. CI provides one (a service container).
// TEST_ADMIN_DATABASE_URL names a superuser connection. Without it every test here fails, none is skipped.
const adminUrl = process.env["TEST_ADMIN_DATABASE_URL"];
const migrationsDir = path.resolve(import.meta.dirname, "..", "..", "migrations");
const schemas: string[] = [];

function newSchema(): string {
  const name = `community_test_${randomBytes(6).toString("hex")}`;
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
  if (!adminUrl || schemas.length === 0) return;
  const client = await adminClient();
  try {
    for (const name of schemas) await client.query(`DROP SCHEMA IF EXISTS "${name}" CASCADE`);
  } finally {
    await client.end();
  }
});

function tempMigrations(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "community-migrations-"));
  for (const [name, sql] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), sql);
  return dir;
}

describe("migration runner (NF-DAT-03)", () => {
  it("T-DAT-005: [community] files apply in order and are recorded with a checksum", async () => {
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

  it("T-DAT-006: [community] a changed applied file stops the run and applies nothing", async () => {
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

  it("T-DAT-005: [community] the community migration creates the messages table with its checks", async () => {
    const schema = await migratedSchema();
    const client = await adminClient();
    try {
      const tables = await client.query<{ table_name: string }>("SELECT table_name FROM information_schema.tables WHERE table_schema = $1 AND table_name <> 'schema_migrations' ORDER BY table_name", [schema]);
      expect(tables.rows.map((r) => r.table_name)).toContain("messages");
      const insert = (body: string, status: string, sender = "b", id = "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e"): Promise<unknown> =>
        client.query(
          `INSERT INTO "${schema}".messages (id, listing_id, seller_id, buyer_id, sender_id, body, status) VALUES ($1, '7c1d9e22-4b6f-4a58-8d0e-1f2a3b4c5d6e', 's', 'b', $4, $2, $3)`,
          [id, body, status, sender],
        );
      await expect(insert("", "published")).rejects.toThrow();
      await expect(insert("a".repeat(1001), "published")).rejects.toThrow();
      await expect(insert("Hello", "confirmed")).rejects.toThrow();
      await expect(insert("Hello", "published", "")).rejects.toThrow();
      await expect(insert("a".repeat(1000), "pending")).resolves.toBeDefined();
      await expect(insert("Hello", "pending")).rejects.toThrow();
    } finally {
      await client.end();
    }
  });

  it("T-DAT-005: [community] the community migration creates product_reviews with its checks and one review per buyer and listing", async () => {
    const schema = await migratedSchema();
    const client = await adminClient();
    try {
      const tables = await client.query<{ table_name: string }>("SELECT table_name FROM information_schema.tables WHERE table_schema = $1 AND table_name <> 'schema_migrations' ORDER BY table_name", [schema]);
      expect(tables.rows.map((r) => r.table_name)).toContain("product_reviews");
      const insert = (overrides: { id?: string; buyer?: string; stars?: number; body?: string; status?: string; label?: string | null; p?: number | null } = {}): Promise<unknown> =>
        client.query(
          `INSERT INTO "${schema}".product_reviews (id, listing_id, seller_id, buyer_id, author_name, stars, body, sentiment_label, p_positive, status)
           VALUES ($1, '7c1d9e22-4b6f-4a58-8d0e-1f2a3b4c5d6e', 's', $2, 'Bea', $3, $4, $5, $6, $7)`,
          [overrides.id ?? "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e", overrides.buyer ?? "b", overrides.stars ?? 4, overrides.body ?? "Fine", overrides.label ?? null, overrides.p ?? null, overrides.status ?? "pending"],
        );
      await expect(insert({ stars: 0 })).rejects.toThrow();
      await expect(insert({ stars: 6 })).rejects.toThrow();
      await expect(insert({ body: "" })).rejects.toThrow();
      await expect(insert({ body: "a".repeat(1001) })).rejects.toThrow();
      await expect(insert({ status: "confirmed" })).rejects.toThrow();
      await expect(insert({ label: "neutral" })).rejects.toThrow();
      await expect(insert({ p: 1.5 })).rejects.toThrow();
      await expect(insert({ buyer: "" })).rejects.toThrow();
      await expect(insert({ stars: 5, body: "a".repeat(1000), label: "positive", p: 0.9, status: "published" })).resolves.toBeDefined();
      await expect(insert({ id: "4f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e" })).rejects.toThrow(/unique|duplicate/i);
      await expect(insert({ id: "4f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e", buyer: "other" })).resolves.toBeDefined();
    } finally {
      await client.end();
    }
  });
});

let pool: pg.Pool | undefined;

messageStoreSuite("PostgreSQL", async () => {
  const schema = await migratedSchema();
  pool = new pg.Pool({ connectionString: adminUrl, options: `-c search_path=${schema}` });
  const messages = new PgMessageRepository(pool);
  return { harness: assembleApp(messages), messages, close: async () => pool?.end() };
});

let reviewPool: pg.Pool | undefined;

reviewStoreSuite("PostgreSQL", async () => {
  const schema = await migratedSchema();
  reviewPool = new pg.Pool({ connectionString: adminUrl, options: `-c search_path=${schema}` });
  return { reviews: new PgReviewRepository(reviewPool), close: async () => reviewPool?.end() };
});
