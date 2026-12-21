import { describe, expect, it } from "vitest";
import * as categoriesContract from "../../../contracts/catalog/categories.schema.js";
import * as internalContract from "../../../contracts/catalog/internal-listing.schema.js";
import * as archiveContract from "../../../contracts/catalog/listing-archive.schema.js";
import * as byIdContract from "../../../contracts/catalog/listing-by-id.schema.js";
import * as createContract from "../../../contracts/catalog/listing-create.schema.js";
import * as statusContract from "../../../contracts/catalog/listing-status.schema.js";
import * as updateContract from "../../../contracts/catalog/listing-update.schema.js";
import * as searchContract from "../../../contracts/catalog/listings-search.schema.js";
import * as meContract from "../../../contracts/catalog/me-listings.schema.js";
import * as picturesContract from "../../../contracts/catalog/pictures.schema.js";
import * as sellerContract from "../../../contracts/catalog/seller-listings.schema.js";
import { pictureKeys } from "../../../contracts/catalog/listing-fields.js";
import { errorBodySchema } from "../../../contracts/errors.js";
import type { Scorer } from "../../src/domain/ports.js";
import { buildTestApp, call, createListing, signedIn, validListing } from "../helpers/test-app.js";

/** Holds every listing whose title starts with HOLD, blocks BLOCK, and publishes the rest. */
const titleScorer: Scorer = {
  score: async ({ title }) => {
    if (title.startsWith("HOLD")) return { status: "held", holdReason: "spam_model" };
    if (title.startsWith("BLOCK")) return { status: "blocked", holdReason: "injection_model" };
    return { status: "published", holdReason: null };
  },
};

const ids = (body: { items: { id: string }[] }): string[] => body.items.map((item) => item.id);
const titles = (body: { items: { title: string }[] }): string[] => body.items.map((item) => item.title);

describe("categories and home feed (F-CAT-01)", () => {
  it("T-CAT-001: [catalog] the 4 categories are listed with slug and name", async () => {
    const t = buildTestApp();
    const res = await call(t, "get", "/v1/categories");
    expect(res.status).toBe(200);
    const body = categoriesContract.responseSchema.parse(res.body);
    expect(body.categories).toHaveLength(4);
    expect(body.categories.map((c) => c.slug)).toEqual(["home", "outdoors", "stationery", "accessories"]);
  });

  it("T-CAT-002: [catalog] the home feed has the 8 newest published listings in order", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller", "Sana Seller");
    const created: string[] = [];
    for (let i = 1; i <= 12; i += 1) created.push((await createListing(t, seller, { title: `Item ${i}` })).id);
    const res = await call(t, "get", "/v1/listings?feed=home");
    expect(res.status).toBe(200);
    const body = searchContract.responseSchema.parse(res.body);
    expect(ids(body)).toEqual(created.slice(4).reverse());
    expect(body.pageSize).toBe(8);
    expect(body.total).toBe(12);
  });

  it("T-CAT-003: [catalog] a held listing stays out of the feed", async () => {
    const t = buildTestApp({ scorer: titleScorer });
    const seller = signedIn(t, "seller");
    const shown = await createListing(t, seller, { title: "Shown" });
    await createListing(t, seller, { title: "HOLD this one" });
    const res = await call(t, "get", "/v1/listings?feed=home");
    expect(ids(res.body)).toEqual([shown.id]);
  });
});

describe("search, filter and sort (F-CAT-02)", () => {
  it("T-CAT-004: [catalog] text search matches the title, case-insensitive, and the description", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const mug = await createListing(t, seller, { title: "Stoneware Mug", description: "Blue glaze" });
    const lamp = await createListing(t, seller, { title: "Desk Lamp", description: "Goes well with a mug" });
    await createListing(t, seller, { title: "Notebook", description: "Lined" });
    const byTitle = await call(t, "get", "/v1/listings?q=MUG");
    expect(byTitle.status).toBe(200);
    expect(ids(searchContract.responseSchema.parse(byTitle.body)).sort()).toEqual([mug.id, lamp.id].sort());
    const none = await call(t, "get", "/v1/listings?q=zzz");
    expect(none.body).toEqual({ items: [], page: 1, pageSize: 12, total: 0 });
  });

  it("T-CAT-005: [catalog] category, minimum and maximum price apply together", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    await createListing(t, seller, { title: "A", categorySlug: "home", priceCents: 500 });
    const inside = await createListing(t, seller, { title: "B", categorySlug: "home", priceCents: 2500 });
    await createListing(t, seller, { title: "C", categorySlug: "home", priceCents: 9000 });
    await createListing(t, seller, { title: "D", categorySlug: "outdoors", priceCents: 2500 });
    const res = await call(t, "get", "/v1/listings?category=home&minPrice=1000&maxPrice=5000");
    expect(res.status).toBe(200);
    expect(ids(res.body)).toEqual([inside.id]);
    const all = await call(t, "get", "/v1/listings?sort=price_asc");
    expect(titles(all.body)).toEqual(["A", "D", "B", "C"]);
    const desc = await call(t, "get", "/v1/listings?sort=price_desc");
    expect(titles(desc.body)[0]).toBe("C");
    const newest = await call(t, "get", "/v1/listings?sort=newest");
    expect(titles(newest.body)).toEqual(["D", "C", "B", "A"]);
  });

  it("T-CAT-006: [catalog] an unknown sort is E_VALIDATION", async () => {
    const t = buildTestApp();
    for (const query of ["sort=rating", "sort=", "sort=price_asc&sort=newest", "page=0", "page=abc", "minPrice=5", "maxPrice=2000000", "category=Home%20Page"]) {
      const res = await call(t, "get", `/v1/listings?${query}`);
      expect(res.status, query).toBe(400);
      expect(errorBodySchema.parse(res.body).error.code).toBe("E_VALIDATION");
    }
  });

  it("T-CAT-007: [catalog] percent, underscore and quote characters are plain text", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    await createListing(t, seller, { title: "Plain Mug" });
    const cotton = await createListing(t, seller, { title: "Scarf", description: "100% cotton_blend" });
    for (const q of ["%", "_", "\\", "'", "' OR '1'='1", "%mug%"]) {
      const res = await call(t, "get", `/v1/listings?q=${encodeURIComponent(q)}`);
      expect(res.status, q).toBe(200);
      const expected = q === "%" || q === "_" ? [cotton.id] : [];
      expect(ids(res.body), q).toEqual(expected);
    }
  });

  it("F-CAT-02: [catalog] results come 12 per page with the total", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    for (let i = 1; i <= 14; i += 1) await createListing(t, seller, { title: `Item ${i}` });
    const first = await call(t, "get", "/v1/listings?q=item");
    expect(first.body.items).toHaveLength(12);
    expect(first.body.total).toBe(14);
    const second = await call(t, "get", "/v1/listings?q=item&page=2");
    expect(second.body.items).toHaveLength(2);
    expect(second.body.page).toBe(2);
    const beyond = await call(t, "get", "/v1/listings?q=item&page=9");
    expect(beyond.body).toMatchObject({ items: [], total: 14 });
  });
});

describe("listing detail (F-CAT-03)", () => {
  it("T-CAT-008: [catalog] a published listing is public with all fields", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller", "Sana Seller");
    const made = await createListing(t, seller);
    const callsBefore = t.identity.calls.length;
    const res = await call(t, "get", `/v1/listings/${made.id}`);
    expect(res.status).toBe(200);
    const body = byIdContract.responseSchema.parse(res.body);
    expect(body).toMatchObject({
      id: made.id,
      title: validListing.title,
      description: validListing.description,
      priceCents: 1800,
      pictureKey: "mug",
      categorySlug: "home",
      categoryName: "Home and kitchen",
      sellerId: seller.userId,
      sellerName: "Sana Seller",
      status: "published",
      holdReason: null,
      archived: false,
    });
    expect(t.identity.calls).toHaveLength(callsBefore);
  });

  it("T-CAT-009: [catalog] a held, blocked or pending listing is E_NOT_FOUND for everyone but the owner", async () => {
    const t = buildTestApp({ scorer: titleScorer });
    const seller = signedIn(t, "seller");
    const other = signedIn(t, "seller");
    const held = await createListing(t, seller, { title: "HOLD me" });
    const blocked = await createListing(t, seller, { title: "BLOCK me" });
    for (const made of [held, blocked]) {
      for (const cookie of [undefined, other.cookie, "session=unknown"]) {
        const res = await call(t, "get", `/v1/listings/${made.id}`, cookie === undefined ? {} : { cookie });
        expect(res.status).toBe(404);
        expect(errorBodySchema.parse(res.body).error.code).toBe("E_NOT_FOUND");
      }
    }
    const missing = await call(t, "get", "/v1/listings/3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e");
    expect(missing.status).toBe(404);
    const notAnId = await call(t, "get", "/v1/listings/not-an-id");
    expect(notAnId.status).toBe(400);
  });

  it("T-CAT-010: [catalog] the owner sees own held listing with its status and reason", async () => {
    const t = buildTestApp({ scorer: titleScorer });
    const seller = signedIn(t, "seller");
    const held = await createListing(t, seller, { title: "HOLD me" });
    const res = await call(t, "get", `/v1/listings/${held.id}`, { cookie: seller.cookie });
    expect(res.status).toBe(200);
    expect(byIdContract.responseSchema.parse(res.body)).toMatchObject({ status: "held", holdReason: "spam_model" });
  });

  it("F-CAT-03: [catalog] identity down still shows published listings and refuses the owner view of a held one", async () => {
    const t = buildTestApp({ scorer: titleScorer });
    const seller = signedIn(t, "seller");
    const shown = await createListing(t, seller);
    const held = await createListing(t, seller, { title: "HOLD me" });
    t.identity.down = true;
    expect((await call(t, "get", `/v1/listings/${shown.id}`, { cookie: seller.cookie })).status).toBe(200);
    expect((await call(t, "get", "/v1/listings?feed=home")).status).toBe(200);
    expect((await call(t, "get", "/v1/categories")).status).toBe(200);
    const owner = await call(t, "get", `/v1/listings/${held.id}`, { cookie: seller.cookie });
    expect(owner.status).toBe(503);
    expect(owner.body.error.code).toBe("E_UPSTREAM");
    expect((await call(t, "get", `/v1/listings/${held.id}`)).status).toBe(404);
  });
});

describe("create a listing (F-CAT-04)", () => {
  it("T-CAT-011: [catalog] a seller creates a listing with an owner and a final status", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller", "Sana Seller");
    const res = await call(t, "post", "/v1/listings", { cookie: seller.cookie, body: validListing });
    expect(res.status).toBe(201);
    const body = createContract.responseSchema.parse(res.body);
    expect(body).toMatchObject({ sellerId: seller.userId, sellerName: "Sana Seller", status: "published", holdReason: null });
    expect(t.scorerCalls).toEqual([{ title: validListing.title, description: validListing.description }]);
    expect(t.store.rows).toHaveLength(1);
  });

  it("T-CAT-012: [catalog] a buyer, a moderator and a visitor cannot create", async () => {
    const t = buildTestApp();
    for (const role of ["buyer", "moderator"] as const) {
      const user = signedIn(t, role);
      const res = await call(t, "post", "/v1/listings", { cookie: user.cookie, body: validListing });
      expect(res.status).toBe(403);
      expect(errorBodySchema.parse(res.body).error.code).toBe("E_FORBIDDEN");
    }
    const anonymous = await call(t, "post", "/v1/listings", { body: validListing });
    expect(anonymous.status).toBe(401);
    expect(anonymous.body.error.code).toBe("E_UNAUTHENTICATED");
    const unknown = await call(t, "post", "/v1/listings", { cookie: "session=unknown", body: validListing });
    expect(unknown.status).toBe(401);
    expect(t.store.rows).toHaveLength(0);
  });

  it("T-CAT-013: [catalog] an unknown picture key is E_VALIDATION and nothing is written", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const res = await call(t, "post", "/v1/listings", { cookie: seller.cookie, body: { ...validListing, pictureKey: "custom-upload" } });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("E_VALIDATION");
    const noCategory = await call(t, "post", "/v1/listings", { cookie: seller.cookie, body: { ...validListing, categorySlug: "nope" } });
    expect(noCategory.status).toBe(400);
    expect(t.store.rows).toHaveLength(0);
    expect(t.scorerCalls).toHaveLength(0);
  });

  it("F-CAT-04: [catalog] a scorer that holds or fails leaves the listing held and the answer is 201", async () => {
    const held = buildTestApp({ scorer: titleScorer });
    const seller = signedIn(held, "seller");
    const res = await call(held, "post", "/v1/listings", { cookie: seller.cookie, body: { ...validListing, title: "HOLD me" } });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: "held", holdReason: "spam_model" });
    const failing = buildTestApp({ scorer: { score: async () => Promise.reject(new Error("trust is down at 127.0.0.1")) } });
    const other = signedIn(failing, "seller");
    const down = await call(failing, "post", "/v1/listings", { cookie: other.cookie, body: validListing });
    expect(down.status).toBe(201);
    expect(down.body).toMatchObject({ status: "held", holdReason: "trust_unavailable" });
    expect(JSON.stringify(down.body)).not.toContain("127.0.0.1");
  });

  it("F-CAT-04: [catalog] identity down on a create is E_UPSTREAM and nothing is written", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    t.identity.down = true;
    const res = await call(t, "post", "/v1/listings", { cookie: seller.cookie, body: validListing });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("E_UPSTREAM");
    expect(t.store.rows).toHaveLength(0);
  });
});

describe("edit and archive (F-CAT-05)", () => {
  it("T-CAT-014: [catalog] an edit goes back to pending, is scored again and gets a new status", async () => {
    const t = buildTestApp({ scorer: titleScorer });
    const seller = signedIn(t, "seller");
    const made = await createListing(t, seller);
    expect(t.scorerCalls).toHaveLength(1);
    const res = await call(t, "patch", `/v1/listings/${made.id}`, { cookie: seller.cookie, body: { description: "HOLD", title: "HOLD edited" } });
    expect(res.status).toBe(200);
    expect(updateContract.responseSchema.parse(res.body)).toMatchObject({ title: "HOLD edited", description: "HOLD", status: "held", holdReason: "spam_model" });
    expect(t.scorerCalls).toHaveLength(2);
    expect(t.scorerCalls[1]).toEqual({ title: "HOLD edited", description: "HOLD" });
    const back = await call(t, "patch", `/v1/listings/${made.id}`, { cookie: seller.cookie, body: { title: "Fine again" } });
    expect(back.status).toBe(409);
    expect(t.store.rows[0]).toMatchObject({ status: "held", title: "HOLD edited" });
    const empty = await call(t, "patch", `/v1/listings/${made.id}`, { cookie: seller.cookie, body: {} });
    expect(empty.status).toBe(400);
    expect(t.scorerCalls).toHaveLength(2);
  });

  it("T-CAT-031: [catalog] a seller cannot edit a blocked, held or archived listing, so moderation stays in force", async () => {
    const t = buildTestApp({ scorer: titleScorer });
    const seller = signedIn(t, "seller");
    const blocked = await createListing(t, seller, { title: "BLOCK me" });
    const held = await createListing(t, seller, { title: "HOLD me" });
    const archived = await createListing(t, seller, { title: "Archive me" });
    await call(t, "post", `/v1/listings/${archived.id}/archive`, { cookie: seller.cookie });
    const calls = t.scorerCalls.length;
    for (const made of [blocked, held, archived]) {
      const res = await call(t, "patch", `/v1/listings/${made.id}`, { cookie: seller.cookie, body: { title: "Fine now" } });
      expect(res.status).toBe(409);
      expect(errorBodySchema.parse(res.body).error.code).toBe("E_CONFLICT");
    }
    expect(t.scorerCalls).toHaveLength(calls);
    expect(t.store.rows.find((r) => r.id === blocked.id)).toMatchObject({ status: "blocked", title: "BLOCK me" });
    expect(t.store.rows.find((r) => r.id === held.id)).toMatchObject({ status: "held", title: "HOLD me" });
    expect(t.store.rows.find((r) => r.id === archived.id)).toMatchObject({ status: "published", title: "Archive me" });
  });

  it("T-CAT-015: [catalog] an archived listing leaves search, feed and the public seller list", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const made = await createListing(t, seller, { title: "Archive me" });
    expect(ids((await call(t, "get", "/v1/listings?q=archive")).body)).toEqual([made.id]);
    const res = await call(t, "post", `/v1/listings/${made.id}/archive`, { cookie: seller.cookie });
    expect(res.status).toBe(200);
    expect(archiveContract.responseSchema.parse(res.body).archived).toBe(true);
    expect((await call(t, "get", "/v1/listings?q=archive")).body.items).toEqual([]);
    expect((await call(t, "get", "/v1/listings?feed=home")).body.items).toEqual([]);
    expect((await call(t, "get", `/v1/sellers/${seller.userId}/listings`)).body.items).toEqual([]);
    expect((await call(t, "get", `/v1/listings/${made.id}`)).status).toBe(404);
    const own = await call(t, "get", "/v1/me/listings", { cookie: seller.cookie });
    expect(own.body.items).toHaveLength(1);
    expect(own.body.items[0].archived).toBe(true);
    expect((await call(t, "post", `/v1/listings/${made.id}/archive`, { cookie: seller.cookie })).status).toBe(200);
  });

  it("T-CAT-016: [catalog] another seller gets E_FORBIDDEN, or E_NOT_FOUND when the listing is not visible", async () => {
    const t = buildTestApp({ scorer: titleScorer });
    const owner = signedIn(t, "seller");
    const other = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const published = await createListing(t, owner);
    const held = await createListing(t, owner, { title: "HOLD me" });
    const edit = await call(t, "patch", `/v1/listings/${published.id}`, { cookie: other.cookie, body: { title: "Mine now" } });
    expect(edit.status).toBe(403);
    expect(errorBodySchema.parse(edit.body).error.code).toBe("E_FORBIDDEN");
    expect((await call(t, "post", `/v1/listings/${published.id}/archive`, { cookie: other.cookie })).status).toBe(403);
    expect((await call(t, "patch", `/v1/listings/${held.id}`, { cookie: other.cookie, body: { title: "Mine now" } })).status).toBe(404);
    expect((await call(t, "post", `/v1/listings/${held.id}/archive`, { cookie: other.cookie })).status).toBe(404);
    expect((await call(t, "patch", `/v1/listings/${published.id}`, { cookie: buyer.cookie, body: { title: "Mine now" } })).status).toBe(403);
    expect((await call(t, "patch", "/v1/listings/3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e", { cookie: owner.cookie, body: { title: "x" } })).status).toBe(404);
    const unchanged = await call(t, "get", `/v1/listings/${published.id}`);
    expect(unchanged.body).toMatchObject({ title: validListing.title, archived: false });
  });
});

describe("seller listings (F-CAT-06)", () => {
  it("T-CAT-017: [catalog] anyone sees only the published, not archived listings of a seller", async () => {
    const t = buildTestApp({ scorer: titleScorer });
    const seller = signedIn(t, "seller");
    const other = signedIn(t, "seller");
    for (const title of ["One", "Two", "Three"]) await createListing(t, seller, { title });
    await createListing(t, seller, { title: "HOLD four" });
    await createListing(t, other, { title: "Not mine" });
    const res = await call(t, "get", `/v1/sellers/${seller.userId}/listings`);
    expect(res.status).toBe(200);
    const body = sellerContract.responseSchema.parse(res.body);
    expect(titles(body)).toEqual(["Three", "Two", "One"]);
    expect(body.total).toBe(3);
  });

  it("T-CAT-018: [catalog] a seller sees all own listings with their statuses and reasons", async () => {
    const t = buildTestApp({ scorer: titleScorer });
    const seller = signedIn(t, "seller");
    for (const title of ["One", "Two", "Three"]) await createListing(t, seller, { title });
    await createListing(t, seller, { title: "HOLD four" });
    const res = await call(t, "get", "/v1/me/listings", { cookie: seller.cookie });
    expect(res.status).toBe(200);
    const body = meContract.responseSchema.parse(res.body);
    expect(body.items.map((item) => item.status)).toEqual(["held", "published", "published", "published"]);
    expect(body.items[0]?.holdReason).toBe("spam_model");
    const buyer = signedIn(t, "buyer");
    expect((await call(t, "get", "/v1/me/listings", { cookie: buyer.cookie })).status).toBe(403);
    expect((await call(t, "get", "/v1/me/listings")).status).toBe(401);
  });
});

describe("internal status and lookup (F-CAT-07)", () => {
  it("T-CAT-019: [catalog] moderation publishes a held listing and blocks a published one", async () => {
    const t = buildTestApp({ scorer: titleScorer });
    const seller = signedIn(t, "seller");
    const held = await createListing(t, seller, { title: "HOLD me" });
    const res = await call(t, "patch", `/internal/v1/listings/${held.id}/status`, { caller: "moderation", body: { status: "published" } });
    expect(res.status).toBe(200);
    expect(statusContract.responseSchema.parse(res.body)).toEqual({ id: held.id, status: "published", holdReason: null });
    expect((await call(t, "get", `/v1/listings/${held.id}`)).status).toBe(200);
    const blocked = await call(t, "patch", `/internal/v1/listings/${held.id}/status`, { caller: "moderation", body: { status: "blocked" } });
    expect(blocked.body.status).toBe("blocked");
    expect((await call(t, "get", `/v1/listings/${held.id}`)).status).toBe(404);
    const overturned = await call(t, "patch", `/internal/v1/listings/${held.id}/status`, { caller: "moderation", body: { status: "published" } });
    expect(overturned.body.status).toBe("published");
  });

  it("T-CAT-019: [catalog] a listing that moderation blocked is not sent to moderation again by the resend", async () => {
    const t = buildTestApp({ scorer: titleScorer });
    const seller = signedIn(t, "seller");
    const held = await createListing(t, seller, { title: "HOLD me" });
    expect(t.moderation.items).toHaveLength(1);
    const blocked = await call(t, "patch", `/internal/v1/listings/${held.id}/status`, { caller: "moderation", body: { status: "blocked" } });
    expect(blocked.status).toBe(200);
    const calls = t.moderation.calls;
    await t.service.resendDue();
    expect(t.moderation.calls).toBe(calls);
  });

  it("T-CAT-020: [catalog] the same change twice answers success and changes nothing", async () => {
    const t = buildTestApp({ scorer: titleScorer });
    const seller = signedIn(t, "seller");
    const held = await createListing(t, seller, { title: "HOLD me" });
    const first = await call(t, "patch", `/internal/v1/listings/${held.id}/status`, { caller: "moderation", body: { status: "published" } });
    const before = JSON.stringify(t.store.rows);
    t.clock.now += 60_000;
    const again = await call(t, "patch", `/internal/v1/listings/${held.id}/status`, { caller: "moderation", body: { status: "published" } });
    expect(first.status).toBe(200);
    expect(again.status).toBe(200);
    expect(again.body).toEqual(first.body);
    expect(JSON.stringify(t.store.rows)).toBe(before);
  });

  it("T-CAT-021: [catalog] the orders and community tokens cannot set a status", async () => {
    const t = buildTestApp({ scorer: titleScorer });
    const seller = signedIn(t, "seller");
    const held = await createListing(t, seller, { title: "HOLD me" });
    for (const caller of ["orders", "community", "web"] as const) {
      const res = await call(t, "patch", `/internal/v1/listings/${held.id}/status`, { caller, body: { status: "published" } });
      expect(res.status, caller).toBe(403);
      expect(res.body.error.code).toBe("E_FORBIDDEN");
    }
    expect(t.store.rows[0]?.status).toBe("held");
  });

  it("F-CAT-07: [catalog] a transition that is not allowed is E_CONFLICT and a missing listing is E_NOT_FOUND", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const made = await createListing(t, seller);
    t.store.rows[0]!.status = "pending";
    const conflict = await call(t, "patch", `/internal/v1/listings/${made.id}/status`, { caller: "moderation", body: { status: "published" } });
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe("E_CONFLICT");
    const missing = await call(t, "patch", "/internal/v1/listings/3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e/status", { caller: "moderation", body: { status: "published" } });
    expect(missing.status).toBe(404);
  });

  it("F-CAT-07: [catalog] community and orders read a listing by id in any status", async () => {
    const t = buildTestApp({ scorer: titleScorer });
    const seller = signedIn(t, "seller");
    const published = await createListing(t, seller);
    const held = await createListing(t, seller, { title: "HOLD me" });
    for (const caller of ["community", "orders"] as const) {
      const res = await call(t, "get", `/internal/v1/listings/${published.id}`, { caller });
      expect(res.status).toBe(200);
      expect(internalContract.responseSchema.parse(res.body)).toEqual({
        id: published.id,
        sellerId: seller.userId,
        title: validListing.title,
        priceCents: 1800,
        status: "published",
        pictureKey: "mug",
      });
      expect((await call(t, "get", `/internal/v1/listings/${held.id}`, { caller })).body.status).toBe("held");
    }
    expect((await call(t, "get", "/internal/v1/listings/3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e", { caller: "orders" })).status).toBe(404);
    expect((await call(t, "get", `/internal/v1/listings/${published.id}`, { caller: "web" })).status).toBe(403);
    expect((await call(t, "get", `/internal/v1/listings/${published.id}`, { caller: "moderation" })).status).toBe(403);
  });
});

describe("built-in pictures (F-CAT-08)", () => {
  it("T-CAT-022: [catalog] the 12 picture keys come with alt text", async () => {
    const t = buildTestApp();
    const res = await call(t, "get", "/v1/pictures");
    expect(res.status).toBe(200);
    const body = picturesContract.responseSchema.parse(res.body);
    expect(body.pictures.map((p) => p.key)).toEqual([...pictureKeys]);
    for (const picture of body.pictures) expect(picture.alt.length).toBeGreaterThan(5);
  });
});

describe("visibility and text (NF-FS-01, NF-SEC-11)", () => {
  it("T-FS-001: [catalog] other users see only published listings in every list and detail", async () => {
    const t = buildTestApp({ scorer: titleScorer });
    const seller = signedIn(t, "seller");
    const viewer = signedIn(t, "buyer");
    const shown = await createListing(t, seller, { title: "Shown" });
    const hidden = [await createListing(t, seller, { title: "HOLD one" }), await createListing(t, seller, { title: "BLOCK two" })];
    for (const path of ["/v1/listings?feed=home", "/v1/listings", "/v1/listings?q=one", `/v1/sellers/${seller.userId}/listings`]) {
      const res = await call(t, "get", path, { cookie: viewer.cookie });
      expect(ids(res.body).filter((id) => hidden.some((h) => h.id === id)), path).toEqual([]);
    }
    expect(ids((await call(t, "get", `/v1/sellers/${seller.userId}/listings`)).body)).toEqual([shown.id]);
    for (const made of hidden) expect((await call(t, "get", `/v1/listings/${made.id}`, { cookie: viewer.cookie })).status).toBe(404);
  });

  it("T-FS-002: [catalog] the owner sees every status in words", async () => {
    const t = buildTestApp({ scorer: titleScorer });
    const seller = signedIn(t, "seller");
    await createListing(t, seller, { title: "Shown" });
    await createListing(t, seller, { title: "HOLD one" });
    await createListing(t, seller, { title: "BLOCK two" });
    const res = await call(t, "get", "/v1/me/listings", { cookie: seller.cookie });
    expect(res.body.items.map((i: { status: string }) => i.status).sort()).toEqual(["blocked", "held", "published"]);
  });

  it("T-SEC-021: [catalog] text is stored and returned unchanged", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const title = `<script>alert("x")</script> & 'quotes' é`;
    const description = "<img src=x onerror=alert(1)>\n  spaces  kept";
    const res = await call(t, "post", "/v1/listings", { cookie: seller.cookie, body: { ...validListing, title, description } });
    expect(res.status).toBe(201);
    expect(res.body.title).toBe(title);
    expect(res.body.description).toBe(description);
    expect(t.store.rows[0]).toMatchObject({ title, description });
    const read = await call(t, "get", `/v1/listings/${res.body.id}`);
    expect(read.body).toMatchObject({ title, description });
  });
});
