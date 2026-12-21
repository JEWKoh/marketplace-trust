import { describe, expect, it } from "vitest";
import { seedBuyers, seedReviews } from "../../src/domain/seed-data.js";
import { CommunityService } from "../../src/services/community-service.js";
import { runSeed } from "../../src/seed.js";
import { FakeCatalog } from "../helpers/fake-catalog.js";
import { FakeIdentity } from "../helpers/fake-identity.js";
import { FakeModeration } from "../helpers/fake-moderation.js";
import { FakeOrders } from "../helpers/fake-orders.js";
import { MemoryMessageRepository } from "../helpers/memory-messages.js";
import { MemoryReviewRepository } from "../helpers/memory-reviews.js";
import { validEnv } from "../helpers/env.js";
import type { ScoreDecision, Scorer } from "../../src/domain/ports.js";

/**
 * A fake of trust that reads the words of the seeded texts: negative words give a negative label, "but" and
 * "however" give mixed, anything else is positive. The disagreement rule is the one of SPEC.md section 4.
 */
const byWords: Scorer = {
  score: async (input): Promise<ScoreDecision> => {
    const label = /disappoint|broke|leaks|terrible/i.test(input.text) ? "negative" : /\bbut\b|however/i.test(input.text) ? "mixed" : "positive";
    const pPositive = { positive: 0.95, mixed: 0.5, negative: 0.08 }[label];
    const stars = input.stars ?? 3;
    const disagreement = (stars >= 4 && pPositive <= 0.2) || (stars <= 2 && pPositive >= 0.8);
    return { status: "published", holdReason: null, sentiment: { label, pPositive }, ...(disagreement ? { disagreement: true } : {}) };
  },
};

/** The listings that seeded orders name, as catalog would know them after its own seed. */
function seedWorld(options: { scorer?: Scorer } = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const identity = new FakeIdentity();
  const buyers = seedBuyers.map((buyer) => identity.addUser("buyer", buyer.name, buyer.email));
  const catalog = new FakeCatalog();
  const orders = new FakeOrders();
  const wanted = new Map<string, string>();
  for (const review of seedReviews) {
    const buyer = buyers.find((b) => b.email === review.buyerEmail);
    wanted.set(review.listingId, `seller${(wanted.size % 4) + 1}`);
    if (buyer) orders.confirm(buyer.userId, review.listingId);
  }
  for (const [id, sellerId] of wanted) catalog.listings.set(id, { id, sellerId, title: "Seed item", priceCents: 1500, status: "published", pictureKey: "mug" });
  const reviews = new MemoryReviewRepository();
  const moderation = new FakeModeration();
  const service = new CommunityService({
    messages: new MemoryMessageRepository(),
    reviews,
    identity,
    catalog,
    orders,
    scorer: options.scorer ?? byWords,
    moderation,
    now: () => new Date("2026-12-20T12:00:00.000Z"),
  });
  const run = (env: Record<string, string | undefined> = validEnv()) => runSeed({ env, identity, service, out: (l) => out.push(l), err: (l) => err.push(l) });
  return { identity, catalog, orders, reviews, moderation, service, out, err, run, buyers };
}

describe("seed data (F-COM-11)", () => {
  it("T-COM-034: [community] the seed creates 8 reviews through the scoring path and one of them has a low-priority queue item", async () => {
    const { reviews, moderation, run, out, orders } = seedWorld();
    expect(await run()).toBe(0);
    expect(reviews.rows).toHaveLength(8);
    expect(seedReviews).toHaveLength(8);
    expect(out.join("\n")).toContain("8");
    expect(reviews.rows.every((row) => row.status === "published")).toBe(true);
    expect(orders.calls.length).toBeGreaterThanOrEqual(8);
    const low = moderation.items.filter((item) => item.priority === "low");
    expect(low).toHaveLength(1);
    expect(low[0]).toMatchObject({ sourceType: "review", status: "published", reason: "rating_text_mismatch" });
    expect(reviews.rows.filter((row) => row.disagreement)).toHaveLength(1);
    expect(moderation.items).toHaveLength(1);
    // every review is by a seeded buyer who bought the listing, on a listing of its seller, with one per pair
    const pairs = new Set(reviews.rows.map((row) => `${row.buyerId}/${row.listingId}`));
    expect(pairs.size).toBe(8);
    expect(reviews.rows.every((row) => row.sellerId.startsWith("seller") && row.authorName.endsWith("Buyer"))).toBe(true);
    expect(new Set(reviews.rows.map((row) => row.sentimentLabel)).size).toBeGreaterThan(1);
  });

  it("T-COM-035: [community] a second run changes nothing and the count is still 8", async () => {
    const { reviews, moderation, run } = seedWorld();
    expect(await run()).toBe(0);
    const before = JSON.stringify(reviews.rows);
    const items = moderation.items.length;
    expect(await run()).toBe(0);
    expect(reviews.rows).toHaveLength(8);
    expect(JSON.stringify(reviews.rows)).toBe(before);
    expect(moderation.items).toHaveLength(items);
  });

  it("T-COM-034: [community] a missing seed variable exits with code 1, names the variable and writes nothing", async () => {
    for (const name of ["DATABASE_URL", "IDENTITY_URL", "CATALOG_URL", "ORDERS_URL", "TRUST_URL", "TOKEN_COMMUNITY_TO_ORDERS", "TOKEN_COMMUNITY_TO_TRUST"]) {
      const env = validEnv();
      delete env[name];
      const { reviews, err, run } = seedWorld();
      expect(await run(env), name).toBe(1);
      expect(reviews.rows).toHaveLength(0);
      expect(err.join("\n")).toContain(name);
    }
    const short = validEnv();
    short["TOKEN_COMMUNITY_TO_ORDERS"] = "short-token-value";
    const { reviews, err, run } = seedWorld();
    expect(await run(short)).toBe(1);
    expect(reviews.rows).toHaveLength(0);
    expect(err.join("\n")).not.toContain("short-token-value");
  });

  it("T-COM-034: [community] identity down, an unknown buyer or a missing order exits with code 1 and writes nothing", async () => {
    const identityDown = seedWorld();
    identityDown.identity.down = true;
    expect(await identityDown.run()).toBe(1);
    expect(identityDown.reviews.rows).toHaveLength(0);
    const unknownBuyer = seedWorld();
    unknownBuyer.identity.accounts.length = 0;
    expect(await unknownBuyer.run()).toBe(1);
    expect(unknownBuyer.reviews.rows).toHaveLength(0);
    const ordersDown = seedWorld();
    ordersDown.orders.down = true;
    expect(await ordersDown.run()).toBe(1);
    expect(ordersDown.reviews.rows).toHaveLength(0);
    const catalogDown = seedWorld();
    catalogDown.catalog.down = true;
    expect(await catalogDown.run()).toBe(1);
    expect(catalogDown.reviews.rows).toHaveLength(0);
  });

  it("T-COM-034: [community] trust down holds the seeded reviews and the seed still ends with code 0 and creates no duplicates when run again", async () => {
    const down: Scorer = { score: async () => Promise.reject(new Error("trust is down")) };
    const { reviews, run } = seedWorld({ scorer: down });
    expect(await run()).toBe(0);
    expect(reviews.rows).toHaveLength(8);
    expect(reviews.rows.every((row) => row.status === "held" && row.holdReason === "trust_unavailable")).toBe(true);
    expect(await run()).toBe(0);
    expect(reviews.rows).toHaveLength(8);
  });
});
