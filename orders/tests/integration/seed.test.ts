import { describe, expect, it } from "vitest";
import { seedBuyers, seedOrders } from "../../src/domain/seed-data.js";
import { runSeed } from "../../src/seed.js";
import { FakeCatalog } from "../helpers/fake-catalog.js";
import { FakeIdentity } from "../helpers/fake-identity.js";
import { MemoryOrderRepository } from "../helpers/memory-orders.js";
import { validEnv } from "../helpers/env.js";

function seedWith(env: Record<string, string | undefined>, options: { listings?: boolean } = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const orders = new MemoryOrderRepository();
  const identity = new FakeIdentity();
  for (const buyer of seedBuyers) identity.addUser("buyer", buyer.name, buyer.email);
  const catalog = new FakeCatalog();
  if (options.listings !== false) {
    const wanted = new Set(seedOrders.flatMap((order) => order.lines.map((line) => line.listingId)));
    let n = 0;
    for (const id of wanted) {
      n += 1;
      catalog.listings.set(id, { id, sellerId: `seller${(n % 4) + 1}`, title: `Seed item ${n}`, priceCents: 1000 + n * 100, status: "published", pictureKey: "mug" });
    }
  }
  const run = () => runSeed({ env, identity, catalog, orders, now: () => new Date("2026-12-20T12:00:00.000Z"), out: (l) => out.push(l), err: (l) => err.push(l) });
  return { orders, identity, catalog, out, err, run };
}

describe("seed data (F-ORD-07)", () => {
  it("T-ORD-021: [orders] two runs leave 6 confirmed orders for the 2 seeded buyers", async () => {
    const { orders, identity, catalog, run } = seedWith(validEnv());
    expect(await run()).toBe(0);
    const numbers = orders.rows.map((r) => r.orderNumber);
    expect(await run()).toBe(0);
    expect(orders.rows).toHaveLength(6);
    expect(orders.rows.map((r) => r.orderNumber)).toEqual(numbers);
    expect(seedOrders).toHaveLength(6);
    expect(orders.rows.every((row) => row.status === "published" && !row.queued)).toBe(true);
    for (const account of identity.accounts) {
      const own = await orders.listByBuyer(account.userId, 1, 20);
      expect(own.total, account.name).toBe(3);
      expect(own.items[0]?.buyerName).toBe(account.name);
    }
    for (const row of orders.rows) {
      const sum = row.lines.reduce((total, line) => total + line.unitPriceCents * line.quantity, 0);
      expect(row.totalCents).toBe(sum);
      for (const line of row.lines) expect(line.unitPriceCents).toBe(catalog.listings.get(line.listingId)?.priceCents);
      expect(row.lines.every((line) => line.sellerId.startsWith("seller"))).toBe(true);
    }
    expect(new Set(orders.rows.map((r) => r.createdAt.getTime())).size).toBe(6);
    expect(new Set(orders.rows.map((r) => r.id)).size).toBe(6);
  });

  it("T-ORD-021: [orders] a missing seed variable exits with code 1, names the variable and writes nothing", async () => {
    for (const name of ["DATABASE_URL", "IDENTITY_URL", "CATALOG_URL", "TOKEN_ORDERS_TO_IDENTITY", "TOKEN_ORDERS_TO_CATALOG"]) {
      const env = validEnv();
      delete env[name];
      const { orders, err, run } = seedWith(env);
      expect(await run(), name).toBe(1);
      expect(orders.rows).toHaveLength(0);
      expect(err.join("\n")).toContain(name);
    }
    const short = validEnv();
    short["TOKEN_ORDERS_TO_CATALOG"] = "short-token-value";
    const { orders, err, run } = seedWith(short);
    expect(await run()).toBe(1);
    expect(orders.rows).toHaveLength(0);
    expect(err.join("\n")).not.toContain("short-token-value");
  });

  it("T-ORD-021: [orders] identity or catalog down, an unknown buyer or a missing listing exits with code 1 and writes nothing", async () => {
    const identityDown = seedWith(validEnv());
    identityDown.identity.down = true;
    expect(await identityDown.run()).toBe(1);
    expect(identityDown.orders.rows).toHaveLength(0);
    const catalogDown = seedWith(validEnv());
    catalogDown.catalog.down = true;
    expect(await catalogDown.run()).toBe(1);
    expect(catalogDown.orders.rows).toHaveLength(0);
    const noListings = seedWith(validEnv(), { listings: false });
    expect(await noListings.run()).toBe(1);
    expect(noListings.orders.rows).toHaveLength(0);
    expect(noListings.err.join("\n")).toMatch(/catalog seed/i);
    const partial = new FakeIdentity();
    partial.addUser("buyer", seedBuyers[0].name, seedBuyers[0].email);
    const full = seedWith(validEnv());
    const orders = new MemoryOrderRepository();
    const err: string[] = [];
    const code = await runSeed({ env: validEnv(), identity: partial, catalog: full.catalog, orders, now: () => new Date(), out: () => {}, err: (l) => err.push(l) });
    expect(code).toBe(1);
    expect(orders.rows).toHaveLength(0);
    expect(seedBuyers).toHaveLength(2);
  });
});
