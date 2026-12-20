import { describe, expect, it } from "vitest";
import { seedListings, seedSellers } from "../../src/domain/seed-data.js";
import { MemoryListingRepository } from "../helpers/memory-listings.js";
import { FakeIdentity } from "../helpers/fake-identity.js";
import { validEnv } from "../helpers/env.js";
import { runSeed } from "../../src/seed.js";

function seedWith(env: Record<string, string | undefined>) {
  const out: string[] = [];
  const err: string[] = [];
  const listings = new MemoryListingRepository();
  const identity = new FakeIdentity();
  for (const seller of seedSellers) identity.addUser("seller", seller.name, seller.email);
  const run = () => runSeed({ env, identity, listings, now: () => new Date("2026-12-20T12:00:00.000Z"), out: (l) => out.push(l), err: (l) => err.push(l) });
  return { listings, identity, out, err, run };
}

describe("seed data (F-CAT-08)", () => {
  it("T-CAT-023: [catalog] two runs leave 4 categories and 12 published listings for the 4 sellers", async () => {
    const { listings, identity, run } = seedWith(validEnv());
    expect(await run()).toBe(0);
    expect(await run()).toBe(0);
    expect(listings.categories).toHaveLength(4);
    expect(listings.rows).toHaveLength(12);
    expect(listings.rows.every((row) => row.status === "published" && !row.archived)).toBe(true);
    const page = await listings.searchPublished({ sort: "newest", page: 1, pageSize: 12 });
    expect(page.total).toBe(12);
    for (const account of identity.accounts) {
      const own = await listings.listBySeller(account.userId, "own", 1, 12);
      expect(own.total, account.name).toBe(3);
      expect(own.items[0]?.sellerName).toBe(account.name);
    }
    expect(new Set(listings.rows.map((r) => r.categorySlug)).size).toBe(4);
    expect(new Set(listings.rows.map((r) => r.pictureKey)).size).toBe(12);
    expect(new Set(listings.rows.map((r) => r.createdAt.getTime())).size).toBe(12);
    expect(seedListings).toHaveLength(12);
  });

  it("T-CAT-024: [catalog] a missing seed variable exits with code 1, names the variable and writes nothing", async () => {
    for (const name of ["DATABASE_URL", "IDENTITY_URL", "TOKEN_CATALOG_TO_IDENTITY"]) {
      const env = validEnv();
      delete env[name];
      const { listings, err, run } = seedWith(env);
      expect(await run(), name).toBe(1);
      expect(listings.categories).toHaveLength(0);
      expect(listings.rows).toHaveLength(0);
      expect(err.join("\n")).toContain(name);
    }
    const short = validEnv();
    short["TOKEN_CATALOG_TO_IDENTITY"] = "short-token-value";
    const { listings, err, run } = seedWith(short);
    expect(await run()).toBe(1);
    expect(listings.rows).toHaveLength(0);
    expect(err.join("\n")).not.toContain("short-token-value");
  });

  it("T-CAT-024: [catalog] identity down or an unknown seller exits with code 1 and writes nothing", async () => {
    const down = seedWith(validEnv());
    down.identity.down = true;
    expect(await down.run()).toBe(1);
    expect(down.listings.categories).toHaveLength(0);
    expect(down.listings.rows).toHaveLength(0);
    expect(seedSellers).toHaveLength(4);
    const partial = new FakeIdentity();
    for (const seller of seedSellers.slice(0, 3)) partial.addUser("seller", seller.name, seller.email);
    const out: string[] = [];
    const err: string[] = [];
    const listings = new MemoryListingRepository();
    const code = await runSeed({ env: validEnv(), identity: partial, listings, now: () => new Date(), out: (l) => out.push(l), err: (l) => err.push(l) });
    expect(code).toBe(1);
    expect(listings.rows).toHaveLength(0);
    expect(listings.categories).toHaveLength(0);
  });
});
