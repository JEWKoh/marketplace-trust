import { describe, expect, it } from "vitest";
import { runMarketplaceClientContract } from "../../../tests/helpers/marketplace-client-contract";
import { fakeListings, fakeSessionCookie } from "./fake-catalog-data";
import { FakeMarketplaceClient } from "./fake-marketplace-client";

runMarketplaceClientContract("FakeMarketplaceClient", (scenario) =>
  scenario === "up" ? new FakeMarketplaceClient() : new FakeMarketplaceClient({ unavailable: "all" }),
);

describe("FakeMarketplaceClient", () => {
  it("T-CLI-001 can make one service unavailable and records its calls", async () => {
    const client = new FakeMarketplaceClient({ unavailable: ["orders"] });
    expect(await client.getServiceHealth("orders")).toEqual({ kind: "unavailable" });
    expect(await client.getServiceHealth("catalog")).toEqual({ kind: "ok", data: { status: "ok" } });
    expect(client.calls).toEqual(["getServiceHealth:orders", "getServiceHealth:catalog"]);
  });

  it("T-CLI-001 search filters by text, category and price, sorts, and pages 12 at a time", async () => {
    const client = new FakeMarketplaceClient();
    const stationery = await client.searchListings({ category: "stationery", sort: "price_desc" });
    expect(stationery.kind === "ok" && stationery.data.items.map((item) => item.categorySlug)).toEqual(["stationery", "stationery", "stationery"]);
    expect(stationery.kind === "ok" && stationery.data.items.map((item) => item.priceCents)).toEqual([2600, 2100, 1200]);
    const range = await client.searchListings({ minPrice: 2000, maxPrice: 2600 });
    expect(range.kind === "ok" && range.data.total).toBe(fakeListings.filter((l) => l.priceCents >= 2000 && l.priceCents <= 2600).length);
    const text = await client.searchListings({ q: "TEAPOT" });
    expect(text.kind === "ok" && text.data.items.map((item) => item.title)).toEqual(["Ceramic Teapot"]);
    const second = await client.searchListings({ page: 2 });
    expect(second.kind === "ok" && second.data.items).toEqual([]);
  });

  it("T-CLI-001 only the owner sees a held or archived listing, and own listings list every status", async () => {
    const held = { ...fakeListings[1]!, status: "held" as const, holdReason: "trust_unavailable" };
    const client = new FakeMarketplaceClient({ listings: [fakeListings[0]!, held] });
    expect((await client.getListing(held.id)).kind).toBe("error");
    expect((await client.getListing(held.id, fakeSessionCookie(held.sellerId))).kind).toBe("ok");
    const own = await client.getOwnListings(fakeSessionCookie(held.sellerId), 1);
    expect(own.kind === "ok" && own.data.items.map((item) => item.status)).toEqual(["published", "held"]);
    expect(await client.getOwnListings("", 1)).toMatchObject({ kind: "error", error: { code: "E_UNAUTHENTICATED" } });
  });

  it("T-CLI-001 create, update and archive work for the owner and refuse anyone else", async () => {
    const client = new FakeMarketplaceClient({ listings: [] });
    const cookie = fakeSessionCookie("u-new");
    const created = await client.createListing(cookie, { title: "Mug", description: "A mug.", priceCents: 1800, categorySlug: "home", pictureKey: "mug" }, {});
    expect(created.kind === "ok" && created.data.status).toBe("published");
    const id = created.kind === "ok" ? created.data.id : "";
    expect(await client.updateListing(fakeSessionCookie("other"), id, { title: "Hijack" }, {})).toMatchObject({ kind: "error", error: { code: "E_FORBIDDEN" } });
    const updated = await client.updateListing(cookie, id, { title: "Mug 2" }, {});
    expect(updated.kind === "ok" && updated.data.title).toBe("Mug 2");
    const archived = await client.archiveListing(cookie, id, {});
    expect(archived.kind === "ok" && archived.data.archived).toBe(true);
    expect((await client.getListing(id)).kind).toBe("error");
  });
});

describe("FakeMarketplaceClient, community (F-WEB-12)", () => {
  const mug = fakeListings[0]!;
  const buyer = fakeSessionCookie("u-buyer-1");
  const seller = fakeSessionCookie(mug.sellerId);

  it("T-WEB-028 a buyer sends a message and the thread has it", async () => {
    const client = new FakeMarketplaceClient();
    const sent = await client.sendMessage(buyer, { listingId: mug.id, body: "Hello" });
    expect(sent.kind === "ok" && sent.data).toMatchObject({ listingId: mug.id, buyerId: "u-buyer-1", senderId: "u-buyer-1", body: "Hello", status: "published" });
    const thread = await client.getThread(buyer, mug.id, "u-buyer-1");
    expect(thread.kind === "ok" && thread.data.items.map((item) => item.body)).toEqual(["Hello"]);
  });

  it("F-WEB-12 sending needs a session, a published listing, and a seller may not message their own listing", async () => {
    const client = new FakeMarketplaceClient();
    const anonymous = await client.sendMessage("", { listingId: mug.id, body: "Hello" });
    expect(anonymous.kind === "error" && anonymous.error.code).toBe("E_UNAUTHENTICATED");
    const unknown = await client.sendMessage(buyer, { listingId: "00000000-0000-4000-8000-00000000ffff", body: "Hello" });
    expect(unknown.kind === "error" && unknown.error.code).toBe("E_NOT_FOUND");
    const own = await client.sendMessage(seller, { listingId: mug.id, body: "Hello" });
    expect(own.kind === "error" && own.error.code).toBe("E_FORBIDDEN");
  });

  it("F-WEB-12 the seller may answer only in a thread that has a published message", async () => {
    const client = new FakeMarketplaceClient();
    const early = await client.sendMessage(seller, { listingId: mug.id, buyerId: "u-buyer-1", body: "Hi" });
    expect(early.kind === "error" && early.error.code).toBe("E_FORBIDDEN");
    await client.sendMessage(buyer, { listingId: mug.id, body: "Hello" });
    const reply = await client.sendMessage(seller, { listingId: mug.id, buyerId: "u-buyer-1", body: "Yes" });
    expect(reply.kind === "ok" && reply.data.senderId).toBe(mug.sellerId);
  });

  it("F-WEB-12 a held message is seen by its sender only, and a stranger gets E_NOT_FOUND", async () => {
    const client = new FakeMarketplaceClient({ messageStatus: "held" });
    await client.sendMessage(buyer, { listingId: mug.id, body: "Hello" });
    const own = await client.getInbox(buyer);
    expect(own.kind === "ok" && own.data.total).toBe(1);
    const other = await client.getInbox(seller);
    expect(other.kind === "ok" && other.data.total).toBe(0);
    const stranger = await client.getThread(fakeSessionCookie("u-stranger"), mug.id, "u-buyer-1");
    expect(stranger.kind === "error" && stranger.error.code).toBe("E_NOT_FOUND");
  });

  it("F-WEB-12 community can be made unavailable on its own", async () => {
    const client = new FakeMarketplaceClient({ unavailable: ["community"] });
    expect(await client.getInbox(buyer)).toEqual({ kind: "unavailable" });
    expect((await client.getHomeFeed()).kind).toBe("ok");
  });
});

describe("FakeMarketplaceClient, reviews (F-WEB-17..F-WEB-19)", () => {
  const mug = fakeListings[0]!;
  const buyer = fakeSessionCookie("u-buyer-1");
  const seller = fakeSessionCookie(mug.sellerId);
  const address = { name: "Bea Buyer", line1: "12 Demo Street", city: "Sampletown", postcode: "10115", country: "Demo Land" };
  const order = { lines: [{ listingId: mug.id, quantity: 1 }], address, payment: { method: "demo" as const } };

  it("T-WEB-042 eligibility needs an order, and a review ends it", async () => {
    const client = new FakeMarketplaceClient();
    const before = await client.getReviewEligibility(buyer, mug.id);
    expect(before).toEqual({ kind: "ok", data: { eligible: false, reason: "no_order" } });
    await client.placeOrder(buyer, order);
    expect(await client.getReviewEligibility(buyer, mug.id)).toEqual({ kind: "ok", data: { eligible: true, reason: "ok" } });
    const created = await client.createReview(buyer, { listingId: mug.id, stars: 5, body: "Lovely" });
    expect(created.kind === "ok" && created.data).toMatchObject({ listingId: mug.id, stars: 5, body: "Lovely", status: "published" });
    expect(await client.getReviewEligibility(buyer, mug.id)).toEqual({ kind: "ok", data: { eligible: false, reason: "already_reviewed" } });
    const second = await client.createReview(buyer, { listingId: mug.id, stars: 1, body: "Again" });
    expect(second.kind === "error" && second.error.code).toBe("E_CONFLICT");
  });

  it("F-WEB-18 a review needs a session and an order", async () => {
    const client = new FakeMarketplaceClient();
    const anonymous = await client.createReview("", { listingId: mug.id, stars: 5, body: "Lovely" });
    expect(anonymous.kind === "error" && anonymous.error.code).toBe("E_UNAUTHENTICATED");
    const without = await client.createReview(buyer, { listingId: mug.id, stars: 5, body: "Lovely" });
    expect(without.kind === "error" && without.error.code).toBe("E_FORBIDDEN");
    const eligibility = await client.getReviewEligibility("", mug.id);
    expect(eligibility.kind === "error" && eligibility.error.code).toBe("E_UNAUTHENTICATED");
  });

  it("T-WEB-039 the list shows published reviews of the listing and the summaries count them", async () => {
    const client = new FakeMarketplaceClient();
    await client.placeOrder(buyer, order);
    await client.createReview(buyer, { listingId: mug.id, stars: 4, body: "Good" });
    const list = await client.getListingReviews(mug.id);
    expect(list.kind === "ok" && list.data.items.map((item) => item.body)).toEqual(["Good"]);
    const summary = await client.getListingReviewSummary(mug.id);
    expect(summary.kind === "ok" && summary.data).toMatchObject({ count: 1, fewReviews: true });
    const empty = await client.getSellerReviewSummary("u-nobody");
    expect(empty).toEqual({ kind: "ok", data: { count: 0, positive: 0, mixed: 0, negative: 0, fewReviews: true } });
    const ofSeller = await client.getSellerReviewSummary(mug.sellerId);
    expect(ofSeller.kind === "ok" && ofSeller.data.count).toBe(1);
  });

  it("T-WEB-045 the trend has 8 weeks, oldest first, and only the seller may read it", async () => {
    const client = new FakeMarketplaceClient();
    const trend = await client.getSentimentTrend(seller, mug.sellerId);
    expect(trend.kind === "ok" && trend.data.weeks).toHaveLength(8);
    if (trend.kind === "ok") expect(trend.data.weeks.map((week) => week.weekStart)).toEqual([...trend.data.weeks.map((week) => week.weekStart)].sort());
    const other = await client.getSentimentTrend(buyer, mug.sellerId);
    expect(other.kind === "error" && other.error.code).toBe("E_FORBIDDEN");
  });

  it("F-WEB-17 community can be made unavailable for reviews", async () => {
    const client = new FakeMarketplaceClient({ unavailable: ["community"] });
    expect(await client.getListingReviewSummary(mug.id)).toEqual({ kind: "unavailable" });
    expect(await client.getSentimentTrend(seller, mug.sellerId)).toEqual({ kind: "unavailable" });
  });
});
