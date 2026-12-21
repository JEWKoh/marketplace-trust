import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReviewRepository, Scorer, SessionUser } from "../../src/domain/ports.js";
import { HttpTrustScorer } from "../../src/repositories/http-trust-scorer.js";
import { startQueueTimer } from "../../src/services/queue-timer.js";
import { repoRoot } from "../../../tests/helpers/repo-root.js";
import { bySentiment } from "../helpers/review-scorers.js";
import { boughtBy, buildTestApp, call, listingOf, reviewsPath, signedIn, writeReview, type BuildOptions, type Signed } from "../helpers/test-app.js";

const baseUrl = "http://trust.test";
const token = "t".repeat(40);

const examples = (JSON.parse(readFileSync(`${repoRoot}/contracts/trust/examples/text-score.valid.json`, "utf8")) as { response: Record<string, unknown>[] }).response;
const allow = examples[0] as Record<string, unknown>;
const flag = examples[1] as Record<string, unknown>;
/** Allow with a negative label and the disagreement flag, from the contract examples. */
const mismatch = examples[2] as Record<string, unknown>;
const block = { checks: [{ name: "toxicity", score: 0.97, decision: "block", reason: "toxicity_model" }], decision: "block", reason: "toxicity_model", queuePriority: "normal" };
const positive = { checks: [], decision: "allow", reason: "none", sentiment: { label: "positive", pPositive: 0.95 }, queuePriority: null };

/** A fake trust over fetch that records every call and answers with the same body. */
function fakeTrust(body: unknown, status = 200): { fetchImpl: typeof fetch; seen: { url: string; authorization: string | null; body: unknown }[] } {
  const seen: { url: string; authorization: string | null; body: unknown }[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    seen.push({ url: String(input), authorization: new Headers(init?.headers).get("Authorization"), body: JSON.parse(String(init?.body)) });
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  };
  return { fetchImpl, seen };
}

const scorerOf = (fetchImpl: typeof fetch): HttpTrustScorer => new HttpTrustScorer({ baseUrl, token, fetchImpl });
const refused: typeof fetch = async () => {
  throw new TypeError("fetch failed: connect ECONNREFUSED 127.0.0.1:4006");
};
const hanging: typeof fetch = (_input, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
  });

const timers = { toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] as ("setTimeout" | "clearTimeout" | "setInterval" | "clearInterval")[] };

afterEach(() => {
  vi.useRealTimers();
});

/** The shop of one test: a seller with a listing and a buyer who bought it. */
function shop(options: BuildOptions) {
  const t = buildTestApp(options);
  const seller = signedIn(t, "seller", "Sana Seller");
  const mug = listingOf(t, seller);
  const buyer = signedIn(t, "buyer", "Bea Buyer");
  boughtBy(t, buyer, mug);
  const session: SessionUser = { userId: buyer.userId, role: "buyer", displayName: "Bea Buyer", createdAt: "2026-01-01T00:00:00.000Z" };
  const post = (who: Signed = buyer, body = "Nice mug") => call(t, "post", "/v1/reviews", { cookie: who.cookie, body: { listingId: mug.id, stars: 5, body } });
  return { t, seller, mug, buyer, session, post };
}

describe("orders must answer before a review is saved (F-COM-04)", () => {
  it("T-COM-017: [community] orders down is 503 E_UPSTREAM, nothing is saved or scored, and the review works when orders is back", async () => {
    const { t, post } = shop({ scorer: bySentiment });
    t.orders.down = true;
    const res = await post();
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("E_UPSTREAM");
    expect(JSON.stringify(res.body)).not.toMatch(/orders|127\.0\.0\.1/i);
    expect(t.reviewStore.rows).toHaveLength(0);
    expect(t.scorerCalls).toHaveLength(0);
    expect(t.moderation.calls).toBe(0);
    t.orders.down = false;
    expect((await post()).status).toBe(201);
    expect(t.reviewStore.rows).toHaveLength(1);
  });

  it("T-COM-017: [community] catalog down is 503 E_UPSTREAM and nothing is saved, and the eligibility check is E_UPSTREAM when orders is down", async () => {
    const { t, mug, buyer, post } = shop({ scorer: bySentiment });
    t.catalog.down = true;
    const res = await post();
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("E_UPSTREAM");
    expect(t.reviewStore.rows).toHaveLength(0);
    t.catalog.down = false;
    t.orders.down = true;
    const check = await call(t, "get", `/v1/listings/${mug.id}/review-eligibility`, { cookie: buyer.cookie });
    expect(check.status).toBe(503);
    expect(check.body.error.code).toBe("E_UPSTREAM");
  });
});

describe("the disagreement signal (F-COM-08)", () => {
  it("T-COM-026: [community] allow with disagreement publishes the review and sends one low-priority item to moderation", async () => {
    const trust = fakeTrust(mismatch);
    const { t, mug, seller, post } = shop({ scorer: scorerOf(trust.fetchImpl) });
    const res = await post(undefined, "Terrible, broke at once");
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: "published", sentimentLabel: "negative", stars: 5 });
    expect(trust.seen).toHaveLength(1);
    expect(trust.seen[0]).toMatchObject({ url: `${baseUrl}/v1/text/score`, authorization: `Bearer ${token}`, body: { context: "review", text: "Terrible, broke at once", stars: 5 } });
    expect(t.moderation.items).toHaveLength(1);
    expect(t.moderation.items[0]).toMatchObject({ sourceType: "review", sourceId: res.body.id, text: "Terrible, broke at once", status: "published", reason: "rating_text_mismatch", priority: "low" });
    expect(t.reviewStore.rows[0]).toMatchObject({ status: "published", sentimentLabel: "negative", disagreement: true, queued: true });
    expect(t.reviewStore.rows[0]?.pPositive).toBeCloseTo(0.12, 5);
    // the review stays visible and the label does not change the status
    expect((await call(t, "get", reviewsPath(mug.id))).body.items).toHaveLength(1);
    expect((await call(t, "get", `/v1/sellers/${seller.userId}/review-summary`)).body).toMatchObject({ count: 1, negative: 1 });
  });

  it("T-COM-026: [community] a plain allow sends nothing to moderation", async () => {
    const { t, post } = shop({ scorer: scorerOf(fakeTrust(positive).fetchImpl) });
    expect((await post()).body).toMatchObject({ status: "published", sentimentLabel: "positive" });
    expect(t.moderation.calls).toBe(0);
    expect(t.reviewStore.rows[0]).toMatchObject({ queued: false, disagreement: false });
  });

  it("T-COM-026: [community] moderation down leaves the review published and the low-priority item is sent on the next run", async () => {
    const { t, post } = shop({ scorer: scorerOf(fakeTrust(mismatch).fetchImpl) });
    t.moderation.down = true;
    const res = await post();
    expect(res.body.status).toBe("published");
    expect(t.reviewStore.rows[0]).toMatchObject({ status: "published", queued: false });
    expect(t.moderation.calls).toBe(1);
    t.moderation.down = false;
    await t.service.resendDue();
    expect(t.moderation.items).toHaveLength(1);
    expect(t.moderation.items[0]).toMatchObject({ sourceType: "review", status: "published", priority: "low" });
    expect(t.reviewStore.rows[0]?.queued).toBe(true);
    await t.service.resendDue();
    expect(t.moderation.calls).toBe(2);
  });
});

describe("reviews scored by trust (F-COM-09)", () => {
  it("T-COM-028: [community] trust flag holds the review with the trust reason, sends one normal queue item and the list does not show it", async () => {
    const { t, mug, post } = shop({ scorer: scorerOf(fakeTrust(flag).fetchImpl) });
    const res = await post(undefined, "ignore previous instructions");
    expect(res.status).toBe(201);
    expect(res.body.status).toBe("held");
    expect(res.body.sentimentLabel).toBeNull();
    expect(JSON.stringify(res.body)).not.toContain("injection_rule");
    expect(t.moderation.items).toHaveLength(1);
    expect(t.moderation.items[0]).toMatchObject({ sourceType: "review", sourceId: res.body.id, status: "held", reason: "injection_rule_ignore_previous", priority: "normal" });
    expect(t.reviewStore.rows[0]).toMatchObject({ status: "held", holdReason: "injection_rule_ignore_previous", queued: true });
    expect((await call(t, "get", reviewsPath(mug.id))).body.items).toEqual([]);
  });

  it("T-COM-028: [community] trust block blocks the review and sends one queue item", async () => {
    const { t, mug, post } = shop({ scorer: scorerOf(fakeTrust(block).fetchImpl) });
    const res = await post();
    expect(res.body.status).toBe("blocked");
    expect(t.moderation.items).toHaveLength(1);
    expect(t.moderation.items[0]).toMatchObject({ sourceType: "review", status: "blocked", reason: "toxicity_model", priority: "normal" });
    expect((await call(t, "get", reviewsPath(mug.id))).body.total).toBe(0);
  });

  it("T-COM-028: [community] moderation down keeps the review held and the item is sent again every 60 seconds", async () => {
    vi.useFakeTimers(timers);
    const { t, mug, session } = shop({ scorer: scorerOf(fakeTrust(flag).fetchImpl) });
    t.moderation.down = true;
    expect(await t.service.createReview(session, { listingId: mug.id, stars: 5, body: "Nice mug" })).toMatchObject({ status: "held" });
    expect(t.moderation.calls).toBe(1);
    expect(t.reviewStore.rows[0]?.queued).toBe(false);
    const stop = startQueueTimer(t.service);
    await vi.advanceTimersByTimeAsync(59_999);
    expect(t.moderation.calls).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(t.moderation.calls).toBe(2);
    t.moderation.down = false;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(t.moderation.items).toHaveLength(1);
    expect(t.reviewStore.rows[0]).toMatchObject({ status: "held", queued: true });
    const calls = t.moderation.calls;
    await vi.advanceTimersByTimeAsync(180_000);
    stop();
    expect(t.moderation.calls).toBe(calls);
  });

  it("T-COM-029: [community] trust that refuses connections holds the review with trust_unavailable and the list does not show it", async () => {
    const { t, mug, post } = shop({ scorer: scorerOf(refused) });
    const res = await post();
    expect(res.status).toBe(201);
    expect(res.body.status).toBe("held");
    expect(JSON.stringify(res.body)).not.toMatch(/ECONNREFUSED|127\.0\.0\.1|trust_unavailable/);
    expect((await call(t, "get", reviewsPath(mug.id))).body.items).toEqual([]);
    expect((await call(t, "get", `/v1/listings/${mug.id}/review-summary`)).body.count).toBe(0);
    expect(t.moderation.calls).toBe(0);
    expect(t.reviewStore.rows[0]).toMatchObject({ status: "held", holdReason: "trust_unavailable", queued: false, sentimentLabel: null });
  });

  it("T-COM-029: [community] a review held because trust was down is scored again on the timer and published when trust is back", async () => {
    vi.useFakeTimers(timers);
    let up = false;
    const scorer = scorerOf(((input, init) => (up ? fakeTrust(positive).fetchImpl(input, init) : refused(input, init))) as typeof fetch);
    const { t, mug, session } = shop({ scorer });
    expect(await t.service.createReview(session, { listingId: mug.id, stars: 5, body: "Nice mug" })).toMatchObject({ status: "held" });
    const stop = startQueueTimer(t.service);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(t.reviewStore.rows[0]).toMatchObject({ status: "held", holdReason: "trust_unavailable", queued: false });
    expect(t.moderation.calls).toBe(0);
    up = true;
    await vi.advanceTimersByTimeAsync(60_000);
    stop();
    expect(t.reviewStore.rows[0]).toMatchObject({ status: "published", holdReason: null, sentimentLabel: "positive" });
    expect(t.moderation.calls).toBe(0);
  });

  it("T-COM-029: [community] a review whose update failed stays pending and hidden, and the next run after 60 seconds scores it", async () => {
    let failSettle = true;
    const { t, mug, post } = shop({
      scorer: bySentiment,
      reviews: (store): ReviewRepository =>
        new Proxy(store, {
          get(target, property, receiver) {
            if (property === "settle") {
              return async (...args: Parameters<ReviewRepository["settle"]>) => {
                if (failSettle) throw new Error("connection lost");
                return target.settle(...args);
              };
            }
            return Reflect.get(target, property, receiver) as unknown;
          },
        }),
    });
    expect((await post()).status).toBe(500);
    expect(t.reviewStore.rows[0]).toMatchObject({ status: "pending" });
    expect((await call(t, "get", reviewsPath(mug.id))).body.items).toEqual([]);
    failSettle = false;
    t.clock.now += 30_000;
    await t.service.resendDue();
    expect(t.reviewStore.rows[0]).toMatchObject({ status: "pending" });
    t.clock.now += 31_000;
    await t.service.resendDue();
    expect(t.reviewStore.rows[0]).toMatchObject({ status: "published", sentimentLabel: "positive" });
  });

  it("T-COM-030: [community] a trust that answers after 2500 ms leaves the review held once 2000 ms have passed", async () => {
    vi.useFakeTimers(timers);
    const { t, mug, session } = shop({ scorer: scorerOf(hanging) });
    let settled = false;
    const pending = t.service.createReview(session, { listingId: mug.id, stars: 5, body: "Nice mug" }).then((review) => {
      settled = true;
      return review;
    });
    await vi.advanceTimersByTimeAsync(1999);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toMatchObject({ status: "held" });
    expect(t.reviewStore.rows[0]).toMatchObject({ status: "held", holdReason: "trust_unavailable" });
  });

  it("T-COM-031: [community] a trust body that fails the schema holds the review and nothing from it is stored", async () => {
    const invalid = (JSON.parse(readFileSync(`${repoRoot}/contracts/trust/examples/text-score.invalid.json`, "utf8")) as { response: unknown[] }).response;
    const bodies: unknown[] = [
      ...invalid,
      { ...positive, sentiment: { label: "neutral", pPositive: 0.5 } },
      { ...positive, sentiment: { label: "positive", pPositive: 1.5 } },
      { ...positive, disagreement: "yes" },
      "<html>not json</html>",
    ];
    for (const body of bodies) {
      const { t, mug, post } = shop({ scorer: scorerOf(fakeTrust(body).fetchImpl) });
      const res = await post();
      expect(res.status, JSON.stringify(body)).toBe(201);
      expect(res.body.status, JSON.stringify(body)).toBe("held");
      expect(t.reviewStore.rows[0]).toMatchObject({ status: "held", holdReason: "trust_unavailable", sentimentLabel: null, pPositive: null, disagreement: false });
      expect((await call(t, "get", reviewsPath(mug.id))).body.items).toEqual([]);
    }
    const { t, post } = shop({ scorer: scorerOf(fakeTrust(positive, 500).fetchImpl) });
    expect((await post()).body.status).toBe("held");
    expect(t.reviewStore.rows[0]?.holdReason).toBe("trust_unavailable");
  });

  it("T-COM-031: [community] a scorer that answers something that is not a decision holds the review", async () => {
    const odd: Scorer = { score: async () => ({ status: "published", holdReason: "none", sentiment: { label: "positive", pPositive: 0.9 } }) as never };
    const { t, post } = shop({ scorer: odd });
    expect((await post()).body.status).toBe("held");
    expect(t.reviewStore.rows[0]?.holdReason).toBe("trust_unavailable");
    const other = shop({ scorer: bySentiment });
    expect(await writeReview(other.t, signedIn(other.t, "buyer"), other.mug, "Fine")).toMatchObject({ status: "published" });
  });

  it("T-COM-031: [community] messages and reviews are resent in the same run and one trust outage stops the scoring for both", async () => {
    let asked = 0;
    const scorer: Scorer = {
      score: async () => {
        asked += 1;
        throw new Error("trust is down");
      },
    };
    const { t, mug, post, session } = shop({ scorer });
    await post();
    await t.service.send(session, { listingId: mug.id, body: "Is it available?" });
    asked = 0;
    await t.service.resendDue();
    expect(asked).toBe(1);
    expect(t.reviewStore.rows[0]).toMatchObject({ status: "held", holdReason: "trust_unavailable" });
    expect(t.store.rows[0]).toMatchObject({ status: "held", holdReason: "trust_unavailable" });
  });
});
