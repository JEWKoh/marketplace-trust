import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as scoreContract from "../../../contracts/trust/order-score.schema.js";
import type { SessionUser } from "../../src/domain/ports.js";
import { orderScoreResponse } from "../../src/domain/schemas.js";
import { HttpModerationClient } from "../../src/repositories/http-moderation-client.js";
import { HttpTrustScorer } from "../../src/repositories/http-trust-scorer.js";
import { startQueueTimer } from "../../src/services/queue-timer.js";
import { repoRoot } from "../../../tests/helpers/repo-root.js";
import { allowAnswer, blockAnswer, fakeTrust, flagAnswer, hanging, refused } from "../helpers/fake-trust.js";
import { buildTestApp, call, listingOf, orderBody, placeOrder, signedIn, validAddress, type TestApp } from "../helpers/test-app.js";

const baseUrl = "http://trust.test";
const token = "t".repeat(40);
const ordersRoot = path.resolve(import.meta.dirname, "..", "..");
const scorerOf = (fetchImpl: typeof fetch): HttpTrustScorer => new HttpTrustScorer({ baseUrl, token, fetchImpl });
const buyerSession: SessionUser = { userId: "buyer-1", role: "buyer", displayName: "Bea Buyer", createdAt: "2026-01-01T00:00:00.000Z" };

afterEach(() => {
  vi.useRealTimers();
});

/** A buyer, a seller with one 4500 cent listing, and the line list of an order for it. */
function setup(t: TestApp): { buyer: ReturnType<typeof signedIn>; lines: { listingId: string; quantity: number }[] } {
  const seller = signedIn(t, "seller");
  const buyer = signedIn(t, "buyer");
  const lamp = listingOf(t, seller, { priceCents: 4500 });
  return { buyer, lines: [{ listingId: lamp.id, quantity: 2 }] };
}

describe("orders scored by trust (F-ORD-06)", () => {
  it("T-ORD-015: [orders] trust allow confirms the order and the features go to POST /v1/orders/score with the orders token", async () => {
    const trust = fakeTrust(allowAnswer);
    const t = buildTestApp({ scorer: scorerOf(trust.fetchImpl) });
    const { buyer, lines } = setup(t);
    const made = await placeOrder(t, buyer, lines);
    expect(made.status).toBe("published");
    expect(t.moderation.calls).toBe(0);
    expect(t.store.rows[0]).toMatchObject({ status: "published", holdReason: null, queued: false });
    expect(trust.seen).toHaveLength(1);
    const seen = trust.seen[0];
    expect(seen).toMatchObject({ url: `${baseUrl}/v1/orders/score`, method: "POST", authorization: `Bearer ${token}` });
    const now = new Date(t.clock.now);
    const features = {
      order_total_cents: 9000,
      item_count: 1,
      max_quantity: 2,
      account_age_days: Math.floor((t.clock.now - Date.parse("2026-01-01T00:00:00.000Z")) / 86_400_000),
      orders_last_24h: 0,
      hour_utc: now.getUTCHours(),
      country_changed: 0,
    };
    expect(seen?.body).toEqual(features);
    expect(scoreContract.requestSchema.safeParse(seen?.body).success).toBe(true);
  });

  it("T-ORD-015: [orders] no address, name or text is sent to trust, and the history and the country change are computed here", async () => {
    const trust = fakeTrust(allowAnswer);
    const t = buildTestApp({ scorer: scorerOf(trust.fetchImpl) });
    const { buyer, lines } = setup(t);
    await placeOrder(t, buyer, lines);
    await placeOrder(t, buyer, lines);
    await placeOrder(t, buyer, lines, { address: { ...validAddress, country: "Other Land" } });
    expect(trust.seen.map((c) => [c.body["orders_last_24h"], c.body["country_changed"]])).toEqual([[0, 0], [1, 0], [2, 1]]);
    const sent = JSON.stringify(trust.seen.map((c) => c.body));
    for (const secret of [validAddress.name, validAddress.line1, validAddress.postcode, "Other Land", buyer.userId, "Stoneware"]) expect(sent).not.toContain(secret);
    // an order older than 24 hours is not counted
    t.clock.now += 25 * 3_600_000;
    await placeOrder(t, buyer, lines);
    expect(trust.seen[3]?.body["orders_last_24h"]).toBe(0);
  });

  it("T-ORD-015: [orders] the trust answer examples pass the orders schema and the invalid ones do not", () => {
    const valid = (JSON.parse(readFileSync(`${repoRoot}/contracts/trust/examples/order-score.valid.json`, "utf8")) as { response: unknown[] }).response;
    for (const example of valid) expect(orderScoreResponse.safeParse(example).success).toBe(true);
    const invalid = (JSON.parse(readFileSync(`${repoRoot}/contracts/trust/examples/order-score.invalid.json`, "utf8")) as { response: unknown[] }).response;
    for (const example of invalid) expect(orderScoreResponse.safeParse(example).success, JSON.stringify(example)).toBe(false);
  });

  it("T-ORD-016: [orders] trust flag holds the order with the trust reason and sends one queue item with a summary and no address", async () => {
    const t = buildTestApp({ scorer: scorerOf(fakeTrust(flagAnswer).fetchImpl) });
    const { buyer, lines } = setup(t);
    t.clock.now += 60_000;
    const res = await call(t, "post", "/v1/orders", { cookie: buyer.cookie, body: orderBody(lines), ip: "10.1.0.1" });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: "held", totalCents: 9000 });
    expect(t.moderation.items).toHaveLength(1);
    const item = t.moderation.items[0];
    expect(item).toMatchObject({ sourceType: "order", sourceId: res.body.id, status: "held", reason: "fraud_cost_threshold", priority: "normal" });
    expect(item?.text).toContain("90.00");
    expect(item?.text).toContain("1 item");
    expect(item?.text).toContain("0.50");
    for (const secret of [validAddress.name, validAddress.line1, validAddress.postcode, validAddress.city, buyer.userId]) expect(item?.text).not.toContain(secret);
    expect(t.store.rows[0]).toMatchObject({ status: "held", holdReason: "fraud_cost_threshold", queued: true });
    expect(t.store.rows[0]?.fraudScore).toBeCloseTo(0.5, 5);
    const history = await call(t, "get", `/v1/orders/${res.body.id}`, { cookie: buyer.cookie });
    expect(history.body.status).toBe("held");
    expect(JSON.stringify(history.body)).not.toMatch(/fraud|score|0\.5/);
  });

  it("T-ORD-016: [orders] a held order is not confirmed: it is not seen by the seller and not eligible for a review", async () => {
    const t = buildTestApp({ scorer: scorerOf(fakeTrust(flagAnswer).fetchImpl) });
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const lamp = listingOf(t, seller);
    await placeOrder(t, buyer, [lamp]);
    expect((await call(t, "get", "/v1/seller/orders", { cookie: seller.cookie })).body.items).toEqual([]);
    const eligible = await call(t, "get", `/internal/v1/eligibility?buyerId=${buyer.userId}&listingId=${lamp.id}`, { caller: "community" });
    expect(eligible.body).toEqual({ eligible: false });
  });

  it("T-ORD-016: [orders] trust block blocks the order and sends one queue item", async () => {
    const t = buildTestApp({ scorer: scorerOf(fakeTrust(blockAnswer).fetchImpl) });
    const { buyer, lines } = setup(t);
    const made = await placeOrder(t, buyer, lines);
    expect(made.status).toBe("blocked");
    expect(t.moderation.items).toHaveLength(1);
    expect(t.moderation.items[0]).toMatchObject({ sourceType: "order", sourceId: made.id, status: "blocked", reason: "fraud_high" });
    expect(t.moderation.items[0]?.text).toContain("0.93");
    expect(t.store.rows[0]).toMatchObject({ status: "blocked", queued: true });
  });

  it("T-ORD-016: [orders] a decision of moderation on a held order is kept and the blocked order is not sent again", async () => {
    const t = buildTestApp({ scorer: scorerOf(fakeTrust(flagAnswer).fetchImpl) });
    const { buyer, lines } = setup(t);
    const made = await placeOrder(t, buyer, lines);
    const blocked = await call(t, "patch", `/internal/v1/orders/${made.id}/status`, { caller: "moderation", body: { status: "blocked" } });
    expect(blocked.body).toMatchObject({ status: "blocked" });
    expect(t.store.rows[0]).toMatchObject({ status: "blocked", queued: true });
    const calls = t.moderation.calls;
    await t.service.resendDue();
    expect(t.moderation.calls).toBe(calls);
  });

  it("T-ORD-017: [orders] trust that refuses connections holds the order with reason trust_unavailable", async () => {
    const t = buildTestApp({ scorer: scorerOf(refused) });
    const { buyer, lines } = setup(t);
    const made = await placeOrder(t, buyer, lines);
    expect(made.status).toBe("held");
    expect(JSON.stringify(made)).not.toMatch(/ECONNREFUSED|127\.0\.0\.1|trust_unavailable/);
    expect(t.store.rows[0]).toMatchObject({ status: "held", holdReason: "trust_unavailable", queued: false });
    expect(t.moderation.calls).toBe(0);
  });

  it("T-ORD-017: [orders] a held order that trust could not score is sent to moderation on the next timer run without a score", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
    const t = buildTestApp({ scorer: scorerOf(refused) });
    await t.service.place(buyerSession, { lines: [{ listingId: listingOf(t, signedIn(t, "seller")).id, quantity: 1 }], address: { ...validAddress } });
    expect(t.moderation.calls).toBe(0);
    const stop = startQueueTimer(t.service);
    await vi.advanceTimersByTimeAsync(60_000);
    stop();
    expect(t.moderation.items).toHaveLength(1);
    expect(t.moderation.items[0]).toMatchObject({ sourceType: "order", status: "held", reason: "trust_unavailable" });
    expect(t.moderation.items[0]?.text).toMatch(/score unavailable/);
    expect(t.store.rows[0]).toMatchObject({ status: "held", queued: true });
  });

  it("T-ORD-017: [orders] a trust body that fails the schema, or an error status, holds the order", async () => {
    const bad: [string, unknown, number?][] = [
      ["html", "<html>oops</html>"],
      ["not an object", []],
      ["unknown decision", { ...allowAnswer, decision: "maybe" }],
      ["extra field", { ...allowAnswer, note: "x" }],
      ["score above one", { ...allowAnswer, score: 1.2 }],
      ["a text reason", { ...allowAnswer, reason: "toxicity_model" }],
      ["missing thresholds", { score: 0.1, decision: "allow", reason: "none" }],
      ["an error status with an allow body", allowAnswer, 500],
      ["empty", ""],
    ];
    for (const [label, body, status] of bad) {
      const t = buildTestApp({ scorer: scorerOf(fakeTrust(body, status ?? 200).fetchImpl) });
      const { buyer, lines } = setup(t);
      const made = await placeOrder(t, buyer, lines);
      expect(made.status, label).toBe("held");
      expect(t.store.rows[0], label).toMatchObject({ holdReason: "trust_unavailable", queued: false });
    }
  });

  it("T-ORD-018: [orders] a trust that answers after 2500 ms leaves the order held once 2000 ms have passed", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
    const t = buildTestApp({ scorer: scorerOf(hanging) });
    const listing = listingOf(t, signedIn(t, "seller"));
    let settled = false;
    const pending = t.service.place(buyerSession, { lines: [{ listingId: listing.id, quantity: 1 }], address: { ...validAddress } }).then((order) => {
      settled = true;
      return order;
    });
    await vi.advanceTimersByTimeAsync(1999);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toMatchObject({ status: "held" });
    expect(t.store.rows[0]).toMatchObject({ status: "held", holdReason: "trust_unavailable" });
  });

  it("T-ORD-019: [orders] moderation down keeps the order held and the item is sent again every 60 seconds", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
    const t = buildTestApp({ scorer: scorerOf(fakeTrust(flagAnswer).fetchImpl) });
    t.moderation.down = true;
    const listing = listingOf(t, signedIn(t, "seller"));
    const made = await t.service.place(buyerSession, { lines: [{ listingId: listing.id, quantity: 1 }], address: { ...validAddress } });
    expect(made.status).toBe("held");
    expect(t.moderation.calls).toBe(1);
    expect(t.store.rows[0]?.queued).toBe(false);
    const stop = startQueueTimer(t.service);
    await vi.advanceTimersByTimeAsync(59_999);
    expect(t.moderation.calls).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(t.moderation.calls).toBe(2);
    expect(t.store.rows[0]).toMatchObject({ status: "held", queued: false });
    t.moderation.down = false;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(t.moderation.items).toHaveLength(1);
    expect(t.moderation.items[0]?.text).toContain("0.50");
    expect(t.store.rows[0]).toMatchObject({ status: "held", queued: true });
    const calls = t.moderation.calls;
    await vi.advanceTimersByTimeAsync(180_000);
    stop();
    expect(t.moderation.calls).toBe(calls);
  });

  it("T-ORD-019: [orders] an order that was never queued is sent after a restart, because nothing depends on memory", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
    const first = buildTestApp({ scorer: scorerOf(fakeTrust(flagAnswer).fetchImpl) });
    first.moderation.down = true;
    const listing = listingOf(first, signedIn(first, "seller"));
    await first.service.place(buyerSession, { lines: [{ listingId: listing.id, quantity: 1 }], address: { ...validAddress } });
    const second = buildTestApp({ scorer: scorerOf(fakeTrust(flagAnswer).fetchImpl), orders: () => first.store });
    const stop = startQueueTimer(second.service);
    await vi.advanceTimersByTimeAsync(60_000);
    stop();
    expect(second.moderation.items).toHaveLength(1);
    expect(first.store.rows[0]?.queued).toBe(true);
  });

  it("T-ORD-019: [orders] a moderation failure is reported with a code and no order data", async () => {
    const warnings: string[] = [];
    const t = buildTestApp({ scorer: scorerOf(fakeTrust(flagAnswer).fetchImpl), warn: (code) => warnings.push(code) });
    t.moderation.down = true;
    const { buyer, lines } = setup(t);
    await placeOrder(t, buyer, lines);
    expect(warnings).toEqual(["moderation_unavailable"]);
    expect(JSON.stringify(warnings)).not.toMatch(/9000|90\.00|Bea/);
  });
});

describe("the moderation client", () => {
  const queueItemExample = (JSON.parse(readFileSync(`${repoRoot}/contracts/moderation/examples/queue-submit.valid.json`, "utf8")) as { response: unknown[] }).response[0];
  const item = { sourceType: "order", sourceId: "abc", text: "Order total 90.00", status: "held", reason: "fraud_high", priority: "normal" } as const;

  it("T-ORD-016: [orders] the item goes to POST /internal/v1/queue with the orders token and fails on a refusal or a bad body", async () => {
    const seen: { url: string; authorization: string | null; body: unknown }[] = [];
    const ok: typeof fetch = async (input, init) => {
      seen.push({ url: String(input), authorization: new Headers(init?.headers).get("Authorization"), body: JSON.parse(String(init?.body)) });
      return new Response(JSON.stringify(queueItemExample), { status: 201, headers: { "Content-Type": "application/json" } });
    };
    await new HttpModerationClient({ baseUrl: "http://moderation.test", token, fetchImpl: ok }).submit(item);
    expect(seen).toEqual([{ url: "http://moderation.test/internal/v1/queue", authorization: `Bearer ${token}`, body: item }]);
    for (const [status, body] of [[503, { error: { code: "E_UPSTREAM", message: "x" } }], [200, "<html>"], [401, "nope"]] as const) {
      const answer: typeof fetch = async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
      await expect(new HttpModerationClient({ baseUrl: "http://moderation.test", token, fetchImpl: answer }).submit(item), String(status)).rejects.toMatchObject({ code: "E_UPSTREAM" });
    }
    await expect(new HttpModerationClient({ baseUrl: "http://moderation.test", token, fetchImpl: refused }).submit(item)).rejects.toMatchObject({ code: "E_UPSTREAM" });
  });
});

describe("the temporary scorer is gone", () => {
  it("T-ORD-015: [orders] the PublishAllScorer file and every reference to it are deleted", () => {
    expect(existsSync(path.join(ordersRoot, "src", "services", "publish-all-scorer.ts"))).toBe(false);
    const main = readFileSync(path.join(ordersRoot, "src", "main.ts"), "utf8");
    expect(main).not.toMatch(/PublishAllScorer|publish-all-scorer/);
    expect(main).toMatch(/HttpTrustScorer/);
    expect(main).toMatch(/HttpModerationClient/);
    expect(main).toMatch(/startQueueTimer/);
  });
});
