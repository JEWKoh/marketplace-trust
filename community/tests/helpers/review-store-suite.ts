import { afterAll, describe, expect, it } from "vitest";
import type { NewReview, ReviewRepository, ReviewVerdict } from "../../src/domain/ports.js";

export interface ReviewStoreUnderTest {
  reviews: ReviewRepository;
  close: () => Promise<void>;
}

const reviewId = (n: number): string => `4a1b8c1e-5a0d-4e7b-9c36-${String(n).padStart(12, "0")}`;
const listingId = (n: number): string => `8c1d9e22-4b6f-4a58-8d0e-${String(n).padStart(12, "0")}`;

const published = (label: "positive" | "mixed" | "negative", pPositive: number, disagreement = false): ReviewVerdict => ({ status: "published", holdReason: null, sentiment: { label, pPositive }, disagreement });

/**
 * One suite for the review store, run against the memory fake and against PostgreSQL (NF-COD-01).
 * Both must pass the same cases, so the fake cannot drift from the real store.
 */
export function reviewStoreSuite(name: string, open: () => Promise<ReviewStoreUnderTest>): void {
  describe(`review store: ${name}`, () => {
    let opened: ReviewStoreUnderTest | undefined;
    const store = async (): Promise<ReviewStoreUnderTest> => {
      opened ??= await open();
      return opened;
    };
    afterAll(async () => {
      await opened?.close();
    });

    const base = new Date("2026-12-01T10:00:00.000Z");
    const review = (n: number, listing: number, buyerId: string, sellerId = "store-seller", stars = 4, body = `Text ${n}`): NewReview => ({
      id: reviewId(n),
      listingId: listingId(listing),
      sellerId,
      buyerId,
      authorName: `Author ${buyerId}`,
      stars,
      body,
      createdAt: new Date(base.getTime() + n * 60_000),
    });

    it(`T-COD-002: [community] ${name} saves a review once per buyer and listing and reads it back`, async () => {
      const { reviews } = await store();
      const body = `It's "fine"; DROP TABLE product_reviews; -- \\ 100% ok`;
      const first = await reviews.insertPending(review(1, 1, "buyer-a", "store-seller", 5, body));
      expect(first).toMatchObject({ id: reviewId(1), listingId: listingId(1), sellerId: "store-seller", buyerId: "buyer-a", authorName: "Author buyer-a", stars: 5, body, sentimentLabel: null, pPositive: null, disagreement: false, status: "pending", holdReason: null, queued: false });
      expect(first?.createdAt.toISOString()).toBe("2026-12-01T10:01:00.000Z");
      expect(await reviews.findById(reviewId(1))).toEqual(first);
      expect(await reviews.findById(reviewId(999))).toBeNull();
      expect(await reviews.hasReview(listingId(1), "buyer-a")).toBe(true);
      expect(await reviews.hasReview(listingId(1), "buyer-b")).toBe(false);
      expect(await reviews.hasReview(listingId(2), "buyer-a")).toBe(false);
      // the second review of the same listing by the same buyer is refused and changes nothing
      expect(await reviews.insertPending(review(2, 1, "buyer-a"))).toBeNull();
      expect(await reviews.findById(reviewId(2))).toBeNull();
      expect(await reviews.insertPending(review(3, 2, "buyer-a"))).not.toBeNull();
      expect(await reviews.insertPending(review(4, 1, "buyer-b"))).not.toBeNull();
    });

    it(`T-COD-002: [community] ${name} settles a pending review once and moves a status only from the expected one`, async () => {
      const { reviews } = await store();
      expect(await reviews.settle(reviewId(1), "held", published("positive", 0.9))).toBeNull();
      expect(await reviews.settle(reviewId(999), "pending", published("positive", 0.9))).toBeNull();
      const settled = await reviews.settle(reviewId(1), "pending", published("positive", 0.9));
      expect(settled).toMatchObject({ status: "published", holdReason: null, sentimentLabel: "positive", disagreement: false, queued: false });
      expect(settled?.pPositive).toBeCloseTo(0.9, 5);
      expect(await reviews.settle(reviewId(1), "pending", published("negative", 0.1))).toBeNull();
      expect(await reviews.settle(reviewId(3), "pending", { status: "held", holdReason: "spam_model", sentiment: null, disagreement: false })).toMatchObject({ status: "held", holdReason: "spam_model", sentimentLabel: null, pPositive: null });
      expect(await reviews.settle(reviewId(4), "pending", { status: "blocked", holdReason: "toxicity_model", sentiment: { label: "negative", pPositive: 0.05 }, disagreement: false })).toMatchObject({ status: "blocked", sentimentLabel: "negative" });
      // moderation: from the expected status only, and the item then counts as known to moderation
      expect(await reviews.transition(reviewId(3), "published", "blocked", null)).toBeNull();
      expect(await reviews.transition(reviewId(999), "held", "published", null)).toBeNull();
      expect(await reviews.transition(reviewId(3), "held", "published", null)).toMatchObject({ status: "published", holdReason: null, queued: true });
      expect(await reviews.transition(reviewId(3), "published", "held", "spam_model")).toMatchObject({ status: "held", holdReason: "spam_model", queued: true });
    });

    it(`T-COD-002: [community] ${name} lists published reviews newest first and counts them by listing and seller`, async () => {
      const { reviews } = await store();
      // listing 5 of seller-x: 12 published reviews with one held and one blocked, in a clean scope
      for (let n = 0; n < 14; n += 1) await reviews.insertPending(review(20 + n, 5, `lister-${n}`, "seller-x", (n % 5) + 1));
      for (let n = 0; n < 12; n += 1) await reviews.settle(reviewId(20 + n), "pending", published(n < 6 ? "positive" : n < 9 ? "mixed" : "negative", n < 6 ? 0.9 : n < 9 ? 0.5 : 0.1));
      await reviews.settle(reviewId(32), "pending", { status: "held", holdReason: "spam_model", sentiment: null, disagreement: false });
      await reviews.settle(reviewId(33), "pending", { status: "blocked", holdReason: "toxicity_model", sentiment: null, disagreement: false });
      const firstPage = await reviews.listPublished(listingId(5), 1, 10);
      expect(firstPage.total).toBe(12);
      expect(firstPage.items.map((r) => r.id)).toEqual(Array.from({ length: 10 }, (_unused, index) => reviewId(31 - index)));
      const secondPage = await reviews.listPublished(listingId(5), 2, 10);
      expect(secondPage.items.map((r) => r.id)).toEqual([reviewId(21), reviewId(20)]);
      expect((await reviews.listPublished(listingId(6), 1, 10)).total).toBe(0);
      const stars = Array.from({ length: 12 }, (_unused, index) => (index % 5) + 1).reduce((sum, value) => sum + value, 0);
      expect(await reviews.tally({ listingId: listingId(5) })).toEqual({ count: 12, starsTotal: stars, positive: 6, mixed: 3, negative: 3 });
      expect(await reviews.tally({ sellerId: "seller-x" })).toEqual({ count: 12, starsTotal: stars, positive: 6, mixed: 3, negative: 3 });
      expect(await reviews.tally({ sellerId: "nobody" })).toEqual({ count: 0, starsTotal: 0, positive: 0, mixed: 0, negative: 0 });
      // a second listing of the same seller is counted for the seller and not for the first listing
      await reviews.insertPending(review(40, 7, "lister-0", "seller-x", 2));
      await reviews.settle(reviewId(40), "pending", published("negative", 0.2));
      expect((await reviews.tally({ sellerId: "seller-x" })).count).toBe(13);
      expect((await reviews.tally({ listingId: listingId(5) })).count).toBe(12);
      const since = await reviews.publishedSince("seller-x", new Date(base.getTime() + 25 * 60_000));
      expect(since).toHaveLength(8);
      expect(since.map((row) => row.createdAt.getTime()).sort((a, b) => a - b)[0]).toBe(base.getTime() + 25 * 60_000);
      expect(since.every((row) => row.sentimentLabel !== undefined)).toBe(true);
    });

    it(`T-COD-002: [community] ${name} finds the reviews moderation has not got yet and marks them queued once`, async () => {
      const { reviews } = await store();
      for (let n = 0; n < 5; n += 1) await reviews.insertPending(review(60 + n, 9, `queue-${n}`, "seller-q", 3));
      await reviews.settle(reviewId(60), "pending", published("positive", 0.9)); // plain published: nothing to send
      await reviews.settle(reviewId(61), "pending", published("negative", 0.1, true)); // disagreement: send at low priority
      await reviews.settle(reviewId(62), "pending", { status: "held", holdReason: "spam_model", sentiment: null, disagreement: false });
      await reviews.settle(reviewId(63), "pending", { status: "blocked", holdReason: "toxicity_model", sentiment: null, disagreement: false });
      const wanted = [reviewId(61), reviewId(62), reviewId(63)];
      const due = (await reviews.listUnqueued(100)).map((r) => r.id).filter((id) => wanted.includes(id));
      expect(due).toEqual(wanted);
      expect((await reviews.listUnqueued(100)).map((r) => r.id)).not.toContain(reviewId(60));
      expect((await reviews.listUnqueued(100)).map((r) => r.id)).not.toContain(reviewId(64)); // still pending
      expect(await reviews.markQueued(reviewId(60), "published")).toBeNull();
      expect(await reviews.markQueued(reviewId(62), "blocked")).toBeNull();
      expect(await reviews.markQueued(reviewId(62), "held")).toMatchObject({ queued: true });
      expect(await reviews.markQueued(reviewId(62), "held")).toBeNull();
      expect(await reviews.markQueued(reviewId(61), "published")).toMatchObject({ queued: true });
      expect((await reviews.listUnqueued(100)).map((r) => r.id).filter((id) => wanted.includes(id))).toEqual([reviewId(63)]);
      // a result of a new scoring is not yet known to moderation
      expect(await reviews.settle(reviewId(62), "held", published("positive", 0.8, true))).toMatchObject({ queued: false });
      expect((await reviews.listUnqueued(100)).map((r) => r.id)).toContain(reviewId(62));
    });

    it(`T-COD-002: [community] ${name} lists pending reviews older than a time`, async () => {
      const { reviews } = await store();
      const stale = await reviews.listStalePending(new Date(base.getTime() + 64 * 60_000 + 1), 100);
      expect(stale.map((r) => r.id)).toContain(reviewId(64));
      expect(stale.every((r) => r.status === "pending")).toBe(true);
      expect((await reviews.listStalePending(new Date(base.getTime() + 64 * 60_000), 100)).map((r) => r.id)).not.toContain(reviewId(64));
      expect(await reviews.listStalePending(new Date(base.getTime() + 64 * 60_000 + 1), 1)).toHaveLength(1);
    });
  });
}
