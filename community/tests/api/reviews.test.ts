import { describe, expect, it } from "vitest";
import { bySentiment } from "../helpers/review-scorers.js";
import { boughtBy, buildTestApp, call, listingOf, reviewsPath, sellerSummaryPath, signedIn, summaryPath, trendPath, writeReview, type Harness, type ReviewView, type Signed, type TestApp } from "../helpers/test-app.js";

const textOf = (items: ReviewView[]): string[] => items.map((r) => r.body);

/** A fresh app with a seller, a listing and the review scorer of the fakes. */
function shop(): { t: TestApp; seller: Signed; mug: { id: string } } {
  const t = buildTestApp({ scorer: bySentiment });
  const seller = signedIn(t, "seller", "Sana Seller");
  return { t, seller, mug: listingOf(t, seller) };
}

/** Writes a review at a fixed time and returns the answer. */
async function reviewAt(t: Harness, buyer: Signed, listing: { id: string }, iso: string, body: string, stars = 4): Promise<ReviewView> {
  boughtBy(t, buyer, listing);
  t.clock.now = Date.parse(iso);
  const res = await call(t, "post", "/v1/reviews", { cookie: buyer.cookie, body: { listingId: listing.id, stars, body } });
  if (res.status !== 201) throw new Error(`review failed with ${res.status}`);
  return res.body as ReviewView;
}

describe("write a product review (F-COM-04)", () => {
  it("T-COM-014: [community] a buyer with a confirmed order posts 4 stars and text and gets the review back with a status and a label", async () => {
    const { t, seller, mug } = shop();
    const buyer = signedIn(t, "buyer", "Bea Buyer");
    boughtBy(t, buyer, mug);
    const res = await call(t, "post", "/v1/reviews", { cookie: buyer.cookie, body: { listingId: mug.id, stars: 4, body: "Solid mug, keeps tea warm." } });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ listingId: mug.id, authorName: "Bea Buyer", stars: 4, body: "Solid mug, keeps tea warm.", sentimentLabel: "positive", status: "published" });
    expect(res.body.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(new Date(res.body.createdAt).toISOString()).toBe(res.body.createdAt);
    expect(res.body).not.toHaveProperty("holdReason");
    expect(res.body).not.toHaveProperty("buyerId");
    expect(res.body).not.toHaveProperty("pPositive");
    expect(t.reviewStore.rows).toHaveLength(1);
    expect(t.reviewStore.rows[0]).toMatchObject({ listingId: mug.id, sellerId: seller.userId, buyerId: buyer.userId, authorName: "Bea Buyer", stars: 4, status: "published", queued: false });
    expect(t.scorerCalls).toEqual([{ context: "review", text: "Solid mug, keeps tea warm.", stars: 4 }]);
    expect(t.orders.calls).toEqual([{ buyerId: buyer.userId, listingId: mug.id }]);
  });

  it("T-COM-014: [community] stars outside 1 to 5, a text outside 1 to 1000 characters, extra fields and a missing session save nothing", async () => {
    const { t, mug } = shop();
    const buyer = signedIn(t, "buyer");
    boughtBy(t, buyer, mug);
    const bad: unknown[] = [
      { listingId: mug.id, stars: 0, body: "ok" },
      { listingId: mug.id, stars: 6, body: "ok" },
      { listingId: mug.id, stars: 4.5, body: "ok" },
      { listingId: mug.id, stars: "4", body: "ok" },
      { listingId: mug.id, stars: 4, body: "" },
      { listingId: mug.id, stars: 4, body: "a".repeat(1001) },
      { listingId: mug.id, body: "ok" },
      { listingId: "not-a-uuid", stars: 4, body: "ok" },
      { listingId: mug.id, stars: 4, body: "ok", sellerId: "someone" },
      { listingId: mug.id, stars: 4, body: "ok", status: "published" },
      { listingId: mug.id, stars: 4, body: "ok", buyerId: "someone" },
    ];
    for (const body of bad) {
      const res = await call(t, "post", "/v1/reviews", { cookie: buyer.cookie, body });
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.body.error.code).toBe("E_VALIDATION");
    }
    const anonymous = await call(t, "post", "/v1/reviews", { body: { listingId: mug.id, stars: 4, body: "ok" } });
    expect(anonymous.status).toBe(401);
    expect(anonymous.body.error.code).toBe("E_UNAUTHENTICATED");
    expect(t.reviewStore.rows).toHaveLength(0);
    expect(t.scorerCalls).toHaveLength(0);
    const edge = await call(t, "post", "/v1/reviews", { cookie: buyer.cookie, body: { listingId: mug.id, stars: 5, body: "r".repeat(1000) } });
    expect(edge.status).toBe(201);
  });

  it("T-COM-015: [community] a buyer without a confirmed order is E_FORBIDDEN and nothing is saved or scored", async () => {
    const { t, mug } = shop();
    const buyer = signedIn(t, "buyer");
    const res = await call(t, "post", "/v1/reviews", { cookie: buyer.cookie, body: { listingId: mug.id, stars: 5, body: "Never bought it" } });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("E_FORBIDDEN");
    expect(t.orders.calls).toHaveLength(1);
    expect(t.reviewStore.rows).toHaveLength(0);
    expect(t.scorerCalls).toHaveLength(0);
    // an order for another listing does not help
    const other = listingOf(t, signedIn(t, "seller"));
    boughtBy(t, buyer, other);
    expect((await call(t, "post", "/v1/reviews", { cookie: buyer.cookie, body: { listingId: mug.id, stars: 5, body: "Wrong listing" } })).status).toBe(403);
    expect(t.reviewStore.rows).toHaveLength(0);
  });

  it("T-COM-015: [community] the seller cannot review the own listing, an unknown or unpublished listing is E_FORBIDDEN too", async () => {
    const { t, seller, mug } = shop();
    boughtBy(t, seller, mug);
    const own = await call(t, "post", "/v1/reviews", { cookie: seller.cookie, body: { listingId: mug.id, stars: 5, body: "Best seller ever" } });
    expect(own.status).toBe(403);
    const buyer = signedIn(t, "buyer");
    const unknown = "9d1d9e22-4b6f-4a58-8d0e-1f2a3b4c5d6e";
    t.orders.confirm(buyer.userId, unknown);
    expect((await call(t, "post", "/v1/reviews", { cookie: buyer.cookie, body: { listingId: unknown, stars: 5, body: "Ghost" } })).status).toBe(403);
    const held = listingOf(t, seller, { status: "held" });
    boughtBy(t, buyer, held);
    expect((await call(t, "post", "/v1/reviews", { cookie: buyer.cookie, body: { listingId: held.id, stars: 5, body: "Hidden" } })).status).toBe(403);
    expect(t.reviewStore.rows).toHaveLength(0);
    expect(t.scorerCalls).toHaveLength(0);
  });

  it("T-COM-016: [community] a second review of the same listing by the same buyer is E_CONFLICT and the first stays", async () => {
    const { t, mug } = shop();
    const buyer = signedIn(t, "buyer");
    const first = await writeReview(t, buyer, mug, "First thoughts", 3);
    const again = await call(t, "post", "/v1/reviews", { cookie: buyer.cookie, body: { listingId: mug.id, stars: 1, body: "Changed my mind" } });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("E_CONFLICT");
    expect(t.reviewStore.rows).toHaveLength(1);
    expect(t.reviewStore.rows[0]).toMatchObject({ id: first.id, stars: 3, body: "First thoughts" });
    expect(t.scorerCalls).toHaveLength(1);
    // another buyer may review the same listing
    await writeReview(t, signedIn(t, "buyer"), mug, "Also good");
    expect(t.reviewStore.rows).toHaveLength(2);
  });

  it("T-COM-014: [community] the eligibility endpoint tells a buyer whether and why a review can be written", async () => {
    const { t, mug } = shop();
    const buyer = signedIn(t, "buyer");
    const none = await call(t, "get", `/v1/listings/${mug.id}/review-eligibility`, { cookie: buyer.cookie });
    expect(none.status).toBe(200);
    expect(none.body).toEqual({ eligible: false, reason: "no_order" });
    boughtBy(t, buyer, mug);
    expect((await call(t, "get", `/v1/listings/${mug.id}/review-eligibility`, { cookie: buyer.cookie })).body).toEqual({ eligible: true, reason: "ok" });
    await writeReview(t, buyer, mug);
    expect((await call(t, "get", `/v1/listings/${mug.id}/review-eligibility`, { cookie: buyer.cookie })).body).toEqual({ eligible: false, reason: "already_reviewed" });
    const anonymous = await call(t, "get", `/v1/listings/${mug.id}/review-eligibility`);
    expect(anonymous.status).toBe(401);
    expect(anonymous.body.error.code).toBe("E_UNAUTHENTICATED");
    expect((await call(t, "get", "/v1/listings/not-a-uuid/review-eligibility", { cookie: buyer.cookie })).status).toBe(400);
    expect((await call(t, "get", `/v1/listings/${mug.id}/review-eligibility?x=1`, { cookie: buyer.cookie })).status).toBe(400);
    expect((await call(t, "get", `/v1/listings/${mug.id}/review-eligibility`, { caller: "moderation", cookie: buyer.cookie })).status).toBe(403);
  });
});

describe("product reviews list (F-COM-05)", () => {
  it("T-COM-018: [community] a visitor sees published reviews only, newest first, with stars, text, author and label", async () => {
    const { t, mug } = shop();
    const a = signedIn(t, "buyer", "Ann A");
    const b = signedIn(t, "buyer", "Bob B");
    const c = signedIn(t, "buyer", "Cy C");
    const d = signedIn(t, "buyer", "Di D");
    await writeReview(t, a, mug, "Older review", 5);
    const held = await writeReview(t, b, mug, "HOLD this one", 5);
    await writeReview(t, c, mug, "Newest review", 2);
    const blocked = await writeReview(t, d, mug, "BLOCK this one", 1);
    expect([held.status, blocked.status]).toEqual(["held", "blocked"]);
    const res = await call(t, "get", reviewsPath(mug.id), { caller: "web" });
    expect(res.status).toBe(200);
    expect(textOf(res.body.items)).toEqual(["Newest review", "Older review"]);
    expect(res.body).toMatchObject({ page: 1, pageSize: 10, total: 2 });
    expect(res.body.items[0]).toMatchObject({ stars: 2, authorName: "Cy C", sentimentLabel: "positive", status: "published", listingId: mug.id });
    expect(JSON.stringify(res.body)).not.toMatch(/spam_model|toxicity_model|holdReason|buyerId|HOLD|BLOCK/);
  });

  it("T-COM-018: [community] reviews come 10 per page and a bad page or query is E_VALIDATION", async () => {
    const { t, mug } = shop();
    for (let i = 0; i < 12; i += 1) await writeReview(t, signedIn(t, "buyer"), mug, `Review ${i}`);
    const first = await call(t, "get", reviewsPath(mug.id));
    expect(first.body.items).toHaveLength(10);
    expect(first.body.total).toBe(12);
    expect(first.body.items[0].body).toBe("Review 11");
    const second = await call(t, "get", `${reviewsPath(mug.id)}?page=2`);
    expect(textOf(second.body.items)).toEqual(["Review 1", "Review 0"]);
    for (const query of ["?page=0", "?page=x", "?page=1&sort=stars", "?q=a"]) expect((await call(t, "get", `${reviewsPath(mug.id)}${query}`)).status, query).toBe(400);
    expect((await call(t, "get", reviewsPath("nope"))).status).toBe(400);
    const empty = await call(t, "get", reviewsPath("9d1d9e22-4b6f-4a58-8d0e-1f2a3b4c5d6e"));
    expect(empty.status).toBe(200);
    expect(empty.body.items).toEqual([]);
  });

  it("T-COM-018: [community] the list needs the web token and is still read when catalog is down", async () => {
    const { t, mug } = shop();
    await writeReview(t, signedIn(t, "buyer"), mug, "Fine");
    t.catalog.down = true;
    t.orders.down = true;
    t.identity.down = true;
    expect((await call(t, "get", reviewsPath(mug.id))).body.items).toHaveLength(1);
    expect((await call(t, "get", reviewsPath(mug.id), { caller: null })).status).toBe(401);
    expect((await call(t, "get", reviewsPath(mug.id), { caller: "moderation" })).status).toBe(403);
  });

  it("T-COM-019: [community] a published review labelled negative stays in the list with its label", async () => {
    const { t, mug } = shop();
    const negative = await writeReview(t, signedIn(t, "buyer"), mug, "NEGATIVE: it cracked on day two", 1);
    await writeReview(t, signedIn(t, "buyer"), mug, "MIXED: nice glaze, small handle", 3);
    expect(negative).toMatchObject({ status: "published", sentimentLabel: "negative" });
    const res = await call(t, "get", reviewsPath(mug.id));
    expect(res.body.items.map((r: ReviewView) => [r.body, r.sentimentLabel])).toEqual([
      ["MIXED: nice glaze, small handle", "mixed"],
      ["NEGATIVE: it cracked on day two", "negative"],
    ]);
  });
});

describe("product sentiment summary (F-COM-06)", () => {
  it("T-COM-020: [community] six published reviews with five positive and one negative give count 6 and a positive share of 5 of 6", async () => {
    const { t, mug } = shop();
    for (let i = 0; i < 5; i += 1) await writeReview(t, signedIn(t, "buyer"), mug, `Great ${i}`, 5);
    await writeReview(t, signedIn(t, "buyer"), mug, "NEGATIVE broke", 1);
    await writeReview(t, signedIn(t, "buyer"), mug, "HOLD not counted", 5);
    const res = await call(t, "get", summaryPath(mug.id));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ count: 6, positive: 5, mixed: 0, negative: 1, fewReviews: false });
    expect(res.body.positiveShare).toBeCloseTo(5 / 6, 10);
    expect(res.body.averageStars).toBeCloseTo((25 + 1) / 6, 1);
  });

  it("T-COM-021: [community] fewer than 5 published reviews set fewReviews and 5 do not", async () => {
    const { t, mug } = shop();
    for (let i = 1; i <= 5; i += 1) {
      await writeReview(t, signedIn(t, "buyer"), mug, `Review ${i}`);
      const res = await call(t, "get", summaryPath(mug.id));
      expect(res.body.count).toBe(i);
      expect(res.body.fewReviews, `count ${i}`).toBe(i < 5);
    }
    expect((await call(t, "get", summaryPath(mug.id))).body).toMatchObject({ count: 5, positive: 5, positiveShare: 1 });
  });

  it("T-COM-022: [community] a listing without reviews has zero counts and no share and no average", async () => {
    const { t, mug } = shop();
    const res = await call(t, "get", summaryPath(mug.id));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ count: 0, positive: 0, mixed: 0, negative: 0, fewReviews: true });
    expect(res.body).not.toHaveProperty("positiveShare");
    expect(res.body).not.toHaveProperty("averageStars");
    expect((await call(t, "get", summaryPath("not-a-uuid"))).status).toBe(400);
    expect((await call(t, "get", summaryPath(mug.id), { caller: null })).status).toBe(401);
  });
});

describe("seller sentiment summary and trend (F-COM-07)", () => {
  it("T-COM-023: [community] the seller summary covers all published reviews of the listings of that seller and nobody else", async () => {
    const { t, seller, mug } = shop();
    const teapot = listingOf(t, seller, { title: "Ceramic Teapot" });
    const rival = signedIn(t, "seller");
    const lamp = listingOf(t, rival, { title: "Table Lamp" });
    await writeReview(t, signedIn(t, "buyer"), mug, "Great mug");
    await writeReview(t, signedIn(t, "buyer"), mug, "NEGATIVE mug");
    await writeReview(t, signedIn(t, "buyer"), teapot, "MIXED teapot", 3);
    await writeReview(t, signedIn(t, "buyer"), teapot, "HOLD teapot");
    await writeReview(t, signedIn(t, "buyer"), lamp, "Great lamp");
    const res = await call(t, "get", sellerSummaryPath(seller.userId));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ count: 3, positive: 1, mixed: 1, negative: 1, fewReviews: true });
    expect(res.body.positiveShare).toBeCloseTo(1 / 3, 10);
    expect((await call(t, "get", sellerSummaryPath(rival.userId))).body).toMatchObject({ count: 1, positive: 1 });
    expect((await call(t, "get", sellerSummaryPath("nobody-here"))).body).toEqual({ count: 0, positive: 0, mixed: 0, negative: 0, fewReviews: true });
    expect((await call(t, "get", sellerSummaryPath("bad id!"))).status).toBe(400);
  });

  it("T-COM-024: [community] the trend has 8 weeks starting on Monday UTC, oldest first, and empty weeks have count 0", async () => {
    const { t, seller, mug } = shop();
    // 2027-01-13 is a Wednesday. Its week starts on Monday 2027-01-11.
    await reviewAt(t, signedIn(t, "buyer"), mug, "2027-01-13T09:00:00.000Z", "Great now");
    await reviewAt(t, signedIn(t, "buyer"), mug, "2027-01-11T00:00:00.000Z", "NEGATIVE at the start of this week", 1);
    await reviewAt(t, signedIn(t, "buyer"), mug, "2026-12-30T12:00:00.000Z", "Great two weeks ago");
    await reviewAt(t, signedIn(t, "buyer"), mug, "2026-11-25T12:00:00.000Z", "MIXED six weeks ago", 3);
    await reviewAt(t, signedIn(t, "buyer"), mug, "2026-11-20T12:00:00.000Z", "Too old to show");
    t.clock.now = Date.parse("2027-01-13T10:00:00.000Z");
    const res = await call(t, "get", trendPath(seller.userId), { cookie: seller.cookie });
    expect(res.status).toBe(200);
    expect(res.body.weeks).toHaveLength(8);
    expect(res.body.weeks.map((w: { weekStart: string }) => w.weekStart)).toEqual(["2026-11-23", "2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28", "2027-01-04", "2027-01-11"]);
    expect(res.body.weeks.map((w: { count: number }) => w.count)).toEqual([1, 0, 0, 0, 0, 1, 0, 2]);
    expect(res.body.weeks[7].positiveShare).toBeCloseTo(0.5, 10);
    expect(res.body.weeks[5].positiveShare).toBe(1);
    expect(res.body.weeks[0].positiveShare).toBe(0);
    expect(res.body.weeks[1]).toEqual({ weekStart: "2026-11-30", count: 0 });
  });

  it("T-COM-024: [community] a review at Sunday 23:59:59.999 belongs to the week before the one that starts on Monday 00:00", async () => {
    const { t, seller, mug } = shop();
    await reviewAt(t, signedIn(t, "buyer"), mug, "2027-01-10T23:59:59.999Z", "Last second of the week");
    await reviewAt(t, signedIn(t, "buyer"), mug, "2027-01-11T00:00:00.000Z", "First second of the week");
    t.clock.now = Date.parse("2027-01-11T00:00:00.001Z");
    const res = await call(t, "get", trendPath(seller.userId), { cookie: seller.cookie });
    expect(res.body.weeks.map((w: { weekStart: string; count: number }) => [w.weekStart, w.count]).slice(-2)).toEqual([["2027-01-04", 1], ["2027-01-11", 1]]);
  });

  it("T-COM-025: [community] only that seller may read the trend, everyone else gets E_FORBIDDEN", async () => {
    const { t, seller, mug } = shop();
    await writeReview(t, signedIn(t, "buyer"), mug, "Great");
    const buyer = signedIn(t, "buyer");
    const rival = signedIn(t, "seller");
    for (const [who, cookie] of [["buyer", buyer.cookie], ["other seller", rival.cookie]] as const) {
      const res = await call(t, "get", trendPath(seller.userId), { cookie });
      expect(res.status, who).toBe(403);
      expect(res.body.error.code).toBe("E_FORBIDDEN");
      expect(JSON.stringify(res.body)).not.toContain("weeks");
    }
    expect((await call(t, "get", trendPath(seller.userId), { caller: "moderation", cookie: seller.cookie })).status).toBe(403);
    const none = await call(t, "get", trendPath(seller.userId));
    expect(none.status).toBe(401);
    expect(none.body.error.code).toBe("E_UNAUTHENTICATED");
    expect((await call(t, "get", trendPath(seller.userId), { cookie: seller.cookie })).status).toBe(200);
    expect((await call(t, "get", trendPath("bad id!"), { cookie: seller.cookie })).status).toBe(400);
  });
});

describe("a moderator rejects a low-priority review (F-COM-08)", () => {
  it("T-COM-027: [community] after moderation sets blocked the review is gone from the list and the summary, and a repeat is success", async () => {
    const { t, mug } = shop();
    const made = await writeReview(t, signedIn(t, "buyer"), mug, "MISMATCH five stars but angry", 5);
    expect(made.status).toBe("published");
    await writeReview(t, signedIn(t, "buyer"), mug, "Quite good");
    expect((await call(t, "get", reviewsPath(mug.id))).body.total).toBe(2);
    const path = `/internal/v1/reviews/${made.id}/status`;
    const blocked = await call(t, "patch", path, { caller: "moderation", body: { status: "blocked" } });
    expect(blocked.status).toBe(200);
    expect(blocked.body).toMatchObject({ id: made.id, status: "blocked" });
    const list = await call(t, "get", reviewsPath(mug.id));
    expect(textOf(list.body.items)).toEqual(["Quite good"]);
    expect((await call(t, "get", summaryPath(mug.id))).body.count).toBe(1);
    expect((await call(t, "patch", path, { caller: "moderation", body: { status: "blocked" } })).status).toBe(200);
    expect(t.reviewStore.rows.find((r) => r.id === made.id)).toMatchObject({ status: "blocked", queued: true });
  });

  it("T-COM-027: [community] moderation may approve a held review, only moderation may, and an unknown id is E_NOT_FOUND", async () => {
    const { t, mug } = shop();
    const held = await writeReview(t, signedIn(t, "buyer"), mug, "HOLD me", 4);
    expect(held.status).toBe("held");
    expect((await call(t, "get", reviewsPath(mug.id))).body.total).toBe(0);
    const path = `/internal/v1/reviews/${held.id}/status`;
    const refused = await call(t, "patch", path, { caller: "web", body: { status: "published" } });
    expect(refused.status).toBe(403);
    expect(refused.body.error.code).toBe("E_FORBIDDEN");
    expect(t.reviewStore.rows[0]?.status).toBe("held");
    expect((await call(t, "patch", path, { caller: "moderation", body: { status: "published" } })).status).toBe(200);
    expect(textOf((await call(t, "get", reviewsPath(mug.id))).body.items)).toEqual(["HOLD me"]);
    expect((await call(t, "patch", path, { caller: "moderation", body: { status: "held" } })).status).toBe(400);
    const missing = await call(t, "patch", "/internal/v1/reviews/9d1d9e22-4b6f-4a58-8d0e-1f2a3b4c5d6e/status", { caller: "moderation", body: { status: "blocked" } });
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("E_NOT_FOUND");
  });
});
