import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SeedListing } from "../../src/domain/ports.js";
import { seedCategories, seedListings, seedSellers } from "../../src/domain/seed-data.js";
import { runMigrations } from "../../src/migrate.js";
import { PgListingRepository } from "../../src/repositories/pg-listing-repository.js";
import { runSeed } from "../../src/seed.js";
import { FakeIdentity } from "../helpers/fake-identity.js";
import { validEnv } from "../helpers/env.js";
import { listingStoreSuite } from "../helpers/listing-store-suite.js";
import { assembleApp } from "../helpers/test-app.js";

// Needs a PostgreSQL server. CI provides one (a service container).
// TEST_ADMIN_DATABASE_URL names a superuser connection. Without it every test here fails, none is skipped.
const adminUrl = process.env["TEST_ADMIN_DATABASE_URL"];
const migrationsDir = path.resolve(import.meta.dirname, "..", "..", "migrations");
const schemas: string[] = [];

function newSchema(): string {
  const name = `catalog_test_${randomBytes(6).toString("hex")}`;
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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "catalog-migrations-"));
  for (const [name, sql] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), sql);
  return dir;
}

describe("migration runner (NF-DAT-03)", () => {
  it("T-DAT-005: [catalog] files apply in order and are recorded with a checksum", async () => {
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

  it("T-DAT-006: [catalog] a changed applied file stops the run and applies nothing", async () => {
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

  it("T-DAT-005: [catalog] the catalog migration creates the two tables with their checks", async () => {
    const schema = await migratedSchema();
    const client = await adminClient();
    try {
      const tables = await client.query<{ table_name: string }>("SELECT table_name FROM information_schema.tables WHERE table_schema = $1 AND table_name <> 'schema_migrations' ORDER BY table_name", [schema]);
      expect(tables.rows.map((r) => r.table_name)).toEqual(["categories", "listings"]);
      await client.query(`INSERT INTO "${schema}".categories (slug, name, sort_order) VALUES ('home', 'Home', 1)`);
      const insert = (price: number, status: string): Promise<unknown> =>
        client.query(
          `INSERT INTO "${schema}".listings (id, seller_id, seller_name, title, description, price_cents, category_slug, picture_key, status) VALUES (gen_random_uuid(), 's', 'S', 't', 'd', $1, 'home', 'mug', $2)`,
          [price, status],
        );
      await expect(insert(5, "published")).rejects.toThrow();
      await expect(insert(1800, "scored")).rejects.toThrow();
      await expect(insert(1800, "pending")).resolves.toBeDefined();
    } finally {
      await client.end();
    }
  });
});

let pool: pg.Pool | undefined;

listingStoreSuite("PostgreSQL", async () => {
  const schema = await migratedSchema();
  pool = new pg.Pool({ connectionString: adminUrl, options: `-c search_path=${schema}` });
  const listings = new PgListingRepository(pool);
  await listings.saveSeed(seedCategories, []);
  return { harness: assembleApp(listings), listings, close: async () => pool?.end() };
});

describe("seed data on PostgreSQL (F-CAT-08)", () => {
  it("T-CAT-023: [catalog] two runs leave 4 categories and 12 published listings", async () => {
    const schema = await migratedSchema();
    const seedPool = new pg.Pool({ connectionString: adminUrl, options: `-c search_path=${schema}` });
    try {
      const listings = new PgListingRepository(seedPool);
      const identity = new FakeIdentity();
      for (const seller of seedSellers) identity.addUser("seller", seller.name, seller.email);
      const run = () => runSeed({ env: validEnv(), identity, listings, now: () => new Date("2026-12-20T12:00:00.000Z"), out: () => {}, err: () => {} });
      expect(await run()).toBe(0);
      expect(await run()).toBe(0);
      expect(await listings.listCategories()).toHaveLength(4);
      expect((await listings.searchPublished({ sort: "newest", page: 1, pageSize: 12 })).total).toBe(seedListings.length);
      const counts = await seedPool.query<{ n: number }>("SELECT count(*)::int AS n FROM listings");
      expect(counts.rows[0]?.n).toBe(12);
    } finally {
      await seedPool.end();
    }
  });

  it("T-CAT-024: [catalog] a seed that fails halfway writes nothing", async () => {
    const schema = await migratedSchema();
    const seedPool = new pg.Pool({ connectionString: adminUrl, options: `-c search_path=${schema}` });
    try {
      const listings = new PgListingRepository(seedPool);
      const rowOf = (template: (typeof seedListings)[number]): SeedListing => ({
        id: template.id,
        sellerId: "s1",
        sellerName: "S",
        title: template.title,
        description: template.description,
        priceCents: template.priceCents,
        categorySlug: template.categorySlug,
        pictureKey: template.pictureKey,
        createdAt: new Date("2026-12-20T12:00:00.000Z"),
      });
      const bad = { ...rowOf(seedListings[0]!), categorySlug: "no-such-category" };
      await expect(listings.saveSeed(seedCategories, [rowOf(seedListings[1]!), bad])).rejects.toThrow();
      expect(await listings.listCategories()).toHaveLength(0);
      expect((await seedPool.query<{ n: number }>("SELECT count(*)::int AS n FROM listings")).rows[0]?.n).toBe(0);
    } finally {
      await seedPool.end();
    }
  });
});
