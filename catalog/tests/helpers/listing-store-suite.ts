import { afterAll, describe, expect, it } from "vitest";
import { seedCategories } from "../../src/domain/seed-data.js";
import type { ListingRepository } from "../../src/domain/ports.js";
import { call, createListing, signedIn, validListing, type Harness } from "./test-app.js";

export interface StoreUnderTest {
  harness: Harness;
  listings: ListingRepository;
  close: () => Promise<void>;
}

const newId = (n: number): string => `3f2b8c1e-5a0d-4e7b-9c36-${String(n).padStart(12, "0")}`;

/**
 * One suite for the listing store, run against the memory fake and against PostgreSQL (NF-COD-01).
 * Both must pass the same cases, so the fake cannot drift from the real store.
 */
export function listingStoreSuite(name: string, open: () => Promise<StoreUnderTest>): void {
  describe(`listing store: ${name}`, () => {
    let opened: StoreUnderTest | undefined;
    const store = async (): Promise<StoreUnderTest> => {
      opened ??= await open();
      return opened;
    };
    afterAll(async () => {
      await opened?.close();
    });

    it(`T-COD-002: [catalog] ${name} stores, reads, searches and changes listings the same way`, async () => {
      const { listings } = await store();
      const base = new Date("2026-12-01T10:00:00.000Z");
      const row = (n: number, overrides: Partial<{ title: string; description: string; priceCents: number; categorySlug: string }> = {}) => ({
        id: newId(100 + n),
        sellerId: "store-seller",
        sellerName: "Store Seller",
        title: `Store item ${n}`,
        description: `Description ${n}`,
        priceCents: 1000 * n,
        categorySlug: "home",
        pictureKey: "mug",
        createdAt: new Date(base.getTime() + n * 60_000),
        ...overrides,
      });
      expect((await listings.listCategories()).map((c) => c.slug)).toEqual(["home", "outdoors", "stationery", "accessories"]);
      const first = await listings.insertPending(row(1));
      expect(first).toMatchObject({ status: "pending", holdReason: null, archived: false, queued: false, categoryName: "Home and kitchen" });
      expect(first.createdAt.toISOString()).toBe("2026-12-01T10:01:00.000Z");
      expect(await listings.findById(newId(999))).toBeNull();
      await listings.insertPending(row(2, { categorySlug: "outdoors" }));
      await listings.insertPending(row(3, { title: "Store 100% cotton_blend" }));
      // pending is invisible
      expect((await listings.searchPublished({ sort: "newest", page: 1, pageSize: 12 })).total).toBe(0);
      expect(await listings.transition(newId(101), "held", "published", null)).toBeNull();
      for (const n of [1, 2, 3]) expect((await listings.transition(newId(100 + n), "pending", "published", null))?.status).toBe("published");
      const held = await listings.transition(newId(103), "published", "held", "spam_model");
      expect(held).toMatchObject({ status: "held", holdReason: "spam_model" });
      expect((await listings.transition(newId(103), "held", "published", null))?.holdReason).toBeNull();
      const all = await listings.searchPublished({ sort: "newest", page: 1, pageSize: 2 });
      expect(all.total).toBe(3);
      expect(all.items.map((r) => r.id)).toEqual([newId(103), newId(102)]);
      expect((await listings.searchPublished({ sort: "newest", page: 2, pageSize: 2 })).items.map((r) => r.id)).toEqual([newId(101)]);
      expect((await listings.searchPublished({ sort: "price_asc", page: 1, pageSize: 12 })).items.map((r) => r.id)).toEqual([newId(101), newId(102), newId(103)]);
      expect((await listings.searchPublished({ sort: "price_desc", page: 1, pageSize: 12 })).items.map((r) => r.id)).toEqual([newId(103), newId(102), newId(101)]);
      const filtered = await listings.searchPublished({ sort: "newest", page: 1, pageSize: 12, category: "home", minPrice: 2000 });
      expect(filtered.items.map((r) => r.id)).toEqual([newId(103)]);
      expect((await listings.searchPublished({ sort: "newest", page: 1, pageSize: 12, maxPrice: 1500 })).total).toBe(1);
      expect((await listings.searchPublished({ sort: "newest", page: 1, pageSize: 12, text: "STORE ITEM" })).total).toBe(2);
      expect((await listings.searchPublished({ sort: "newest", page: 1, pageSize: 12, text: "description 3" })).total).toBe(1);
      expect((await listings.searchPublished({ sort: "newest", page: 1, pageSize: 12, text: "%" })).items.map((r) => r.id)).toEqual([newId(103)]);
      expect((await listings.searchPublished({ sort: "newest", page: 1, pageSize: 12, text: "_" })).items.map((r) => r.id)).toEqual([newId(103)]);
      expect((await listings.searchPublished({ sort: "newest", page: 1, pageSize: 12, text: "\\" })).total).toBe(0);
      const revised = await listings.revise(newId(101), { title: "Revised", pictureKey: "teapot", categorySlug: "stationery" }, "published");
      expect(revised).toMatchObject({ title: "Revised", pictureKey: "teapot", categorySlug: "stationery", categoryName: "Stationery", status: "pending", holdReason: null });
      expect(await listings.revise(newId(999), { title: "x" }, "published")).toBeNull();
      expect(await listings.revise(newId(102), { title: "x" }, "blocked")).toBeNull();
      const archived = await listings.archive(newId(102));
      expect(archived?.archived).toBe(true);
      expect(await listings.archive(newId(999))).toBeNull();
      expect((await listings.searchPublished({ sort: "newest", page: 1, pageSize: 12 })).items.map((r) => r.id)).toEqual([newId(103)]);
      expect((await listings.listBySeller("store-seller", "public", 1, 12)).total).toBe(1);
      expect((await listings.listBySeller("store-seller", "own", 1, 2)).items).toHaveLength(2);
      expect((await listings.listBySeller("store-seller", "own", 1, 12)).total).toBe(3);
      expect((await listings.listBySeller("nobody", "own", 1, 12)).total).toBe(0);
      await expect(listings.ping()).resolves.toBeUndefined();
    });

    it(`T-CAT-030: [catalog] ${name} lists held and blocked rows that are not queued and marks them queued`, async () => {
      const { listings } = await store();
      const base = { sellerId: "queue-seller", sellerName: "Queue Seller", description: "d", priceCents: 1000, categorySlug: "home", pictureKey: "mug" };
      const at = (n: number): Date => new Date(Date.UTC(2026, 0, 1, 0, n));
      for (const [n, to] of [[1, "held"], [2, "blocked"], [3, "published"]] as const) {
        await listings.insertPending({ ...base, id: newId(200 + n), title: `Queue ${n}`, createdAt: at(n) });
        await listings.transition(newId(200 + n), "pending", to, to === "published" ? null : "spam_model");
      }
      await listings.insertPending({ ...base, id: newId(204), title: "Queue 4", createdAt: at(4) });
      const due = await listings.listUnqueued(10);
      expect(due.map((r) => r.id)).toEqual([newId(201), newId(202)]);
      expect(await listings.listUnqueued(1)).toHaveLength(1);
      expect(await listings.markQueued(newId(201), "blocked")).toBeNull();
      expect(await listings.markQueued(newId(203), "published")).toBeNull();
      expect(await listings.markQueued(newId(201), "held")).toMatchObject({ id: newId(201), queued: true, status: "held" });
      expect((await listings.listUnqueued(10)).map((r) => r.id)).toEqual([newId(202)]);
      await listings.transition(newId(201), "held", "published", null);
      expect((await listings.findById(newId(201)))?.queued).toBe(false);
    });

    it(`T-SEC-003: [catalog] ${name} treats injection strings as data`, async () => {
      const t = await store();
      const seller = signedIn(t.harness, "seller", "Injection Seller");
      const before = (await call(t.harness, "get", "/v1/me/listings", { cookie: seller.cookie })).body.total as number;
      const title = `Robert'); DROP TABLE listings;--`;
      const description = `"; DELETE FROM categories; -- ' OR '1'='1`;
      const made = await createListing(t.harness, seller, { title, description });
      const read = await call(t.harness, "get", `/v1/listings/${made.id}`);
      expect(read.body).toMatchObject({ title, description });
      for (const q of ["' OR '1'='1", "'; DROP TABLE listings;--", "\\'", "%' OR 1=1 --"]) {
        const res = await call(t.harness, "get", `/v1/listings?q=${encodeURIComponent(q)}`);
        expect(res.status, q).toBe(200);
        const expected = q === "' OR '1'='1" ? [made.id] : [];
        expect(res.body.items.map((i: { id: string }) => i.id), q).toEqual(expected);
      }
      const injectedId = await call(t.harness, "get", `/v1/listings/${encodeURIComponent("x' OR '1'='1")}`);
      expect(injectedId.status).toBe(400);
      expect((await call(t.harness, "get", "/v1/categories")).body.categories).toHaveLength(seedCategories.length);
      expect((await call(t.harness, "get", "/v1/me/listings", { cookie: seller.cookie })).body.total).toBe(before + 1);
    });

    it(`T-COD-004: [catalog] ${name} writes nothing on invalid input`, async () => {
      const t = await store();
      const seller = signedIn(t.harness, "seller", "Invalid Seller");
      const before = (await call(t.harness, "get", "/v1/me/listings", { cookie: seller.cookie })).body.total as number;
      const bad: unknown[] = [
        { ...validListing, pictureKey: "custom-upload" },
        { ...validListing, categorySlug: "no-such-category" },
        { ...validListing, priceCents: 5 },
        { ...validListing, title: "" },
        { ...validListing, sellerId: "someone-else" },
        {},
      ];
      for (const body of bad) {
        const res = await call(t.harness, "post", "/v1/listings", { cookie: seller.cookie, body, ip: "10.20.0.3" });
        expect(res.status, JSON.stringify(body)).toBe(400);
      }
      expect((await call(t.harness, "get", "/v1/me/listings", { cookie: seller.cookie })).body.total).toBe(before);
    });
  });
}
