import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedBuyers, seedOrders } from "../../src/domain/seed-data.js";
import { runMigrations } from "../../src/migrate.js";
import { PgOrderRepository } from "../../src/repositories/pg-order-repository.js";
import { runSeed } from "../../src/seed.js";
import { FakeIdentity } from "../helpers/fake-identity.js";
import { validEnv } from "../helpers/env.js";
import { FakeCatalog } from "../helpers/fake-catalog.js";
import { orderStoreSuite } from "../helpers/order-store-suite.js";
import { assembleApp } from "../helpers/test-app.js";

// Needs a PostgreSQL server. CI provides one (a service container).
// TEST_ADMIN_DATABASE_URL names a superuser connection. Without it every test here fails, none is skipped.
const adminUrl = process.env["TEST_ADMIN_DATABASE_URL"];
const migrationsDir = path.resolve(import.meta.dirname, "..", "..", "migrations");
const schemas: string[] = [];

function newSchema(): string {
  const name = `orders_test_${randomBytes(6).toString("hex")}`;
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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "orders-migrations-"));
  for (const [name, sql] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), sql);
  return dir;
}

describe("migration runner (NF-DAT-03)", () => {
  it("T-DAT-005: [orders] files apply in order and are recorded with a checksum", async () => {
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

  it("T-DAT-006: [orders] a changed applied file stops the run and applies nothing", async () => {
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

  it("T-DAT-005: [orders] the orders migration creates the two tables with their checks", async () => {
    const schema = await migratedSchema();
    const client = await adminClient();
    try {
      const tables = await client.query<{ table_name: string }>("SELECT table_name FROM information_schema.tables WHERE table_schema = $1 AND table_name <> 'schema_migrations' ORDER BY table_name", [schema]);
      expect(tables.rows.map((r) => r.table_name)).toEqual(["order_lines", "orders"]);
      const insertOrder = (total: number, status: string, id = "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e"): Promise<unknown> =>
        client.query(
          `INSERT INTO "${schema}".orders (id, buyer_id, buyer_name, total_cents, ship_name, ship_line1, ship_city, ship_postcode, ship_country, status) VALUES ($3, 'b', 'B', $1, 'n', 'l', 'c', 'p', 'y', $2)`,
          [total, status, id],
        );
      await expect(insertOrder(5, "published")).rejects.toThrow();
      await expect(insertOrder(1800, "confirmed")).rejects.toThrow();
      await expect(insertOrder(1800, "pending")).resolves.toBeDefined();
      const insertLine = (quantity: number, price: number, listing = "7c1d9e22-4b6f-4a58-8d0e-1f2a3b4c5d6e"): Promise<unknown> =>
        client.query(
          `INSERT INTO "${schema}".order_lines (order_id, position, listing_id, seller_id, title, unit_price_cents, quantity) VALUES ('3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e', 1, $3, 's', 't', $2, $1)`,
          [quantity, price, listing],
        );
      await expect(insertLine(0, 1800)).rejects.toThrow();
      await expect(insertLine(11, 1800)).rejects.toThrow();
      await expect(insertLine(1, 5)).rejects.toThrow();
      await expect(insertLine(1, 1800)).resolves.toBeDefined();
      await expect(insertLine(1, 1800)).rejects.toThrow();
      await expect(client.query(`DELETE FROM "${schema}".orders WHERE id = '3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e'`)).resolves.toBeDefined();
      expect((await client.query(`SELECT count(*)::int AS n FROM "${schema}".order_lines`)).rows[0]?.n).toBe(0);
    } finally {
      await client.end();
    }
  });
});

let pool: pg.Pool | undefined;

orderStoreSuite("PostgreSQL", async () => {
  const schema = await migratedSchema();
  pool = new pg.Pool({ connectionString: adminUrl, options: `-c search_path=${schema}` });
  const orders = new PgOrderRepository(pool);
  return { harness: assembleApp(orders), orders, close: async () => pool?.end() };
});

describe("seed data on PostgreSQL (F-ORD-07)", () => {
  function catalogWithSeedListings(): FakeCatalog {
    const catalog = new FakeCatalog();
    const wanted = new Set(seedOrders.flatMap((order) => order.lines.map((line) => line.listingId)));
    let n = 0;
    for (const id of wanted) {
      n += 1;
      catalog.listings.set(id, { id, sellerId: `seller${(n % 4) + 1}`, title: `Seed item ${n}`, priceCents: 1000 + n * 100, status: "published", pictureKey: "mug" });
    }
    return catalog;
  }

  it("T-ORD-021: [orders] two runs leave 6 confirmed orders", async () => {
    const schema = await migratedSchema();
    const seedPool = new pg.Pool({ connectionString: adminUrl, options: `-c search_path=${schema}` });
    try {
      const orders = new PgOrderRepository(seedPool);
      const identity = new FakeIdentity();
      for (const buyer of seedBuyers) identity.addUser("buyer", buyer.name, buyer.email);
      const run = () => runSeed({ env: validEnv(), identity, catalog: catalogWithSeedListings(), orders, now: () => new Date("2026-12-20T12:00:00.000Z"), out: () => {}, err: () => {} });
      expect(await run()).toBe(0);
      expect(await run()).toBe(0);
      const counts = await seedPool.query<{ n: number; lines: number; published: number }>(
        "SELECT (SELECT count(*)::int FROM orders) AS n, (SELECT count(*)::int FROM order_lines) AS lines, (SELECT count(*)::int FROM orders WHERE status = 'published') AS published",
      );
      expect(counts.rows[0]?.n).toBe(6);
      expect(counts.rows[0]?.published).toBe(6);
      expect(counts.rows[0]?.lines).toBe(seedOrders.reduce((sum, order) => sum + order.lines.length, 0));
    } finally {
      await seedPool.end();
    }
  });

  it("T-ORD-021: [orders] a seed that fails halfway writes nothing", async () => {
    const schema = await migratedSchema();
    const seedPool = new pg.Pool({ connectionString: adminUrl, options: `-c search_path=${schema}` });
    try {
      const orders = new PgOrderRepository(seedPool);
      const good = {
        id: "3f2b8c1e-5a0d-4e7b-9c36-000000000001",
        buyerId: "b1",
        buyerName: "B",
        totalCents: 1800,
        address: { name: "n", line1: "l", city: "c", postcode: "p", country: "y" },
        lines: [{ listingId: "7c1d9e22-4b6f-4a58-8d0e-000000000001", sellerId: "s1", title: "t", unitPriceCents: 1800, quantity: 1 }],
        createdAt: new Date("2026-12-20T12:00:00.000Z"),
      };
      const bad = { ...good, id: "3f2b8c1e-5a0d-4e7b-9c36-000000000002", lines: [{ ...good.lines[0]!, quantity: 99 }] };
      await expect(orders.saveSeed([good, bad])).rejects.toThrow();
      expect((await seedPool.query<{ n: number }>("SELECT count(*)::int AS n FROM orders")).rows[0]?.n).toBe(0);
      expect((await seedPool.query<{ n: number }>("SELECT count(*)::int AS n FROM order_lines")).rows[0]?.n).toBe(0);
    } finally {
      await seedPool.end();
    }
  });
});
