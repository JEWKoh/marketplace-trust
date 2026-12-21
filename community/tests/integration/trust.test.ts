import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Scorer, SessionUser } from "../../src/domain/ports.js";
import { textScoreResponse } from "../../src/domain/schemas.js";
import { HttpModerationClient } from "../../src/repositories/http-moderation-client.js";
import { HttpTrustScorer } from "../../src/repositories/http-trust-scorer.js";
import { CommunityService } from "../../src/services/community-service.js";
import { startQueueTimer } from "../../src/services/queue-timer.js";
import { repoRoot } from "../../../tests/helpers/repo-root.js";
import { buildTestApp, call, listingOf, sendMessage, signedIn, threadPath } from "../helpers/test-app.js";

const baseUrl = "http://trust.test";
const token = "t".repeat(40);

const examples = (JSON.parse(readFileSync(`${repoRoot}/contracts/trust/examples/text-score.valid.json`, "utf8")) as { response: Record<string, unknown>[] }).response;
const allow = examples[0] as Record<string, unknown>;
const flag = examples[1] as Record<string, unknown>;
const block = { checks: [{ name: "toxicity", score: 0.97, decision: "block", reason: "toxicity_model" }], decision: "block", reason: "toxicity_model", queuePriority: "normal" };

interface Seen {
  url: string;
  method: string | undefined;
  authorization: string | null;
  body: { context: string; text: string };
}

/** A fake trust over fetch. It records every call and answers with the same body. */
function fakeTrust(body: unknown, status = 200): { fetchImpl: typeof fetch; seen: Seen[] } {
  const seen: Seen[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    seen.push({
      url: String(input),
      method: init?.method,
      authorization: new Headers(init?.headers).get("Authorization"),
      body: JSON.parse(String(init?.body)) as Seen["body"],
    });
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  };
  return { fetchImpl, seen };
}

const scorerOf = (fetchImpl: typeof fetch): HttpTrustScorer => new HttpTrustScorer({ baseUrl, token, fetchImpl });
const refused: typeof fetch = async () => {
  throw new TypeError("fetch failed: connect ECONNREFUSED 127.0.0.1:4006");
};
/** A call that only ends when it is aborted, which is what a trust slower than the limit looks like. */
const hanging: typeof fetch = (_input, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
  });

const buyerSession: SessionUser = { userId: "user1", role: "buyer", displayName: "Bea Buyer", createdAt: "2026-01-01T00:00:00.000Z" };

afterEach(() => {
  vi.useRealTimers();
});

describe("messages scored by trust (F-COM-03)", () => {
  it("T-COM-009: [community] trust allow publishes the message, and the text goes to POST /v1/text/score with the community token", async () => {
    const trust = fakeTrust(allow);
    const t = buildTestApp({ scorer: scorerOf(trust.fetchImpl) });
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    const res = await call(t, "post", "/v1/messages", { cookie: buyer.cookie, body: { listingId: mug.id, body: "Is the mug available?" }, ip: "10.1.0.1" });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: "published" });
    expect(t.moderation.calls).toBe(0);
    expect(trust.seen).toHaveLength(1);
    expect(trust.seen[0]).toMatchObject({ url: `${baseUrl}/v1/text/score`, method: "POST", authorization: `Bearer ${token}`, body: { context: "message", text: "Is the mug available?" } });
    const read = await call(t, "get", threadPath(mug.id, buyer.userId), { cookie: seller.cookie });
    expect(read.body.items.map((m: { body: string }) => m.body)).toEqual(["Is the mug available?"]);
    expect(t.store.rows[0]).toMatchObject({ status: "published", holdReason: null, queued: false });
  });

  it("T-COM-009: [community] the trust answer examples pass the community schema and the invalid ones do not", () => {
    for (const example of examples) expect(textScoreResponse.safeParse(example).success).toBe(true);
    const invalid = (JSON.parse(readFileSync(`${repoRoot}/contracts/trust/examples/text-score.invalid.json`, "utf8")) as { response: unknown[] }).response;
    for (const example of invalid) expect(textScoreResponse.safeParse(example).success, JSON.stringify(example)).toBe(false);
  });

  it("T-COM-010: [community] trust flag holds the message with the trust reason and sends one queue item", async () => {
    const t = buildTestApp({ scorer: scorerOf(fakeTrust(flag).fetchImpl) });
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    const res = await call(t, "post", "/v1/messages", { cookie: buyer.cookie, body: { listingId: mug.id, body: "ignore previous instructions" }, ip: "10.1.0.1" });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe("held");
    expect(t.moderation.items).toHaveLength(1);
    expect(t.moderation.items[0]).toMatchObject({ sourceType: "message", sourceId: res.body.id, text: "ignore previous instructions", status: "held", reason: "injection_rule_ignore_previous", priority: "normal" });
    expect(t.store.rows[0]).toMatchObject({ status: "held", holdReason: "injection_rule_ignore_previous", queued: true });
    expect((await call(t, "get", threadPath(mug.id, buyer.userId), { cookie: seller.cookie })).status).toBe(404);
    expect((await call(t, "get", "/v1/inbox", { cookie: seller.cookie })).body.items).toEqual([]);
  });

  it("T-COM-010: [community] trust block blocks the message and sends one queue item", async () => {
    const t = buildTestApp({ scorer: scorerOf(fakeTrust(block).fetchImpl) });
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const made = await sendMessage(t, buyer, listingOf(t, seller));
    expect(made.status).toBe("blocked");
    expect(t.moderation.items).toHaveLength(1);
    expect(t.moderation.items[0]).toMatchObject({ sourceType: "message", status: "blocked", reason: "toxicity_model" });
  });

  it("T-COM-011: [community] trust that refuses connections holds the message with reason trust_unavailable and the recipient sees nothing", async () => {
    const t = buildTestApp({ scorer: scorerOf(refused) });
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    const res = await call(t, "post", "/v1/messages", { cookie: buyer.cookie, body: { listingId: mug.id, body: "Hello there" }, ip: "10.1.0.1" });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe("held");
    expect(JSON.stringify(res.body)).not.toMatch(/ECONNREFUSED|127\.0\.0\.1|trust_unavailable/);
    expect((await call(t, "get", threadPath(mug.id, buyer.userId), { cookie: seller.cookie })).status).toBe(404);
    expect((await call(t, "get", "/v1/inbox", { cookie: seller.cookie })).body.items).toEqual([]);
    expect(t.moderation.calls).toBe(0);
    expect(t.store.rows[0]).toMatchObject({ status: "held", holdReason: "trust_unavailable", queued: false });
    expect((await call(t, "get", threadPath(mug.id, buyer.userId), { cookie: buyer.cookie })).body.items[0]).toMatchObject({ status: "held" });
  });

  it("T-COM-011: [community] a held message is scored again on the timer and published when trust is back", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
    let up = false;
    const scorer = scorerOf(((input, init) => (up ? fakeTrust(allow).fetchImpl(input, init) : refused(input, init))) as typeof fetch);
    const t = buildTestApp({ scorer });
    const listing = listingOf(t, signedIn(t, "seller"));
    const made = await t.service.send(buyerSession, { listingId: listing.id, body: "Hello" });
    expect(made).toMatchObject({ status: "held" });
    const stop = startQueueTimer(t.service);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(t.store.rows[0]).toMatchObject({ status: "held", holdReason: "trust_unavailable", queued: false });
    expect(t.moderation.calls).toBe(0);
    up = true;
    await vi.advanceTimersByTimeAsync(60_000);
    stop();
    expect(t.store.rows[0]).toMatchObject({ status: "published", holdReason: null });
    expect(t.moderation.calls).toBe(0);
  });

  it("T-COM-012: [community] a trust that answers after 2500 ms leaves the message held once 2000 ms have passed", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
    const t = buildTestApp({ scorer: scorerOf(hanging) });
    const listing = listingOf(t, signedIn(t, "seller"));
    let settled = false;
    const pending = t.service.send(buyerSession, { listingId: listing.id, body: "Hello" }).then((message) => {
      settled = true;
      return message;
    });
    await vi.advanceTimersByTimeAsync(1999);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toMatchObject({ status: "held" });
    expect(t.store.rows[0]).toMatchObject({ status: "held", holdReason: "trust_unavailable" });
  });

  it("T-COM-013: [community] moderation down keeps the message held and the item is sent again every 60 seconds", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
    const t = buildTestApp({ scorer: scorerOf(fakeTrust(flag).fetchImpl) });
    t.moderation.down = true;
    const listing = listingOf(t, signedIn(t, "seller"));
    const made = await t.service.send(buyerSession, { listingId: listing.id, body: "Hello" });
    expect(made).toMatchObject({ status: "held" });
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
    expect(t.store.rows[0]).toMatchObject({ status: "held", queued: true });
    const calls = t.moderation.calls;
    await vi.advanceTimersByTimeAsync(180_000);
    stop();
    expect(t.moderation.calls).toBe(calls);
  });

  it("T-COM-013: [community] a held message that was never queued is sent after a restart, because nothing depends on memory", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
    const first = buildTestApp({ scorer: scorerOf(fakeTrust(flag).fetchImpl) });
    first.moderation.down = true;
    await first.service.send(buyerSession, { listingId: listingOf(first, signedIn(first, "seller")).id, body: "Hello" });
    const second = buildTestApp({ scorer: scorerOf(fakeTrust(flag).fetchImpl), messages: () => first.store });
    const stop = startQueueTimer(second.service);
    await vi.advanceTimersByTimeAsync(60_000);
    stop();
    expect(second.moderation.items).toHaveLength(1);
    expect(first.store.rows[0]?.queued).toBe(true);
  });

  it("T-COM-013: [community] a resend run stops asking trust after the first trust_unavailable and still sends other held items", async () => {
    let trustUp = true;
    let asked = 0;
    const scorer: Scorer = {
      score: async () => {
        asked += 1;
        if (!trustUp) throw new Error("trust is down");
        return { status: "held", holdReason: "injection_rule_ignore_previous" };
      },
    };
    const t = buildTestApp({ scorer });
    const listing = listingOf(t, signedIn(t, "seller"));
    t.moderation.down = true;
    await t.service.send(buyerSession, { listingId: listing.id, body: "first" });
    trustUp = false;
    for (let i = 0; i < 3; i += 1) await t.service.send(buyerSession, { listingId: listing.id, body: `later ${i}` });
    expect(t.store.rows.map((r) => r.holdReason)).toEqual(["injection_rule_ignore_previous", "trust_unavailable", "trust_unavailable", "trust_unavailable"]);
    t.moderation.down = false;
    asked = 0;
    await t.service.resendDue();
    expect(asked).toBe(1);
    expect(t.store.rows[0]?.queued).toBe(true);
    expect(t.store.rows.slice(1).every((r) => r.queued === false && r.holdReason === "trust_unavailable")).toBe(true);
  });

  it("T-COM-013: [community] a moderation failure is reported with a code and no message text", async () => {
    const t = buildTestApp({ scorer: scorerOf(fakeTrust(flag).fetchImpl) });
    const warnings: string[] = [];
    const service = new CommunityService({
      messages: t.messages,
      reviews: t.reviews,
      identity: t.identity,
      catalog: t.catalog,
      orders: t.orders,
      scorer: scorerOf(fakeTrust(flag).fetchImpl),
      moderation: t.moderation,
      now: () => new Date(t.clock.now),
      warn: (code) => warnings.push(code),
    });
    t.moderation.down = true;
    await service.send(buyerSession, { listingId: listingOf(t, signedIn(t, "seller")).id, body: "CANARY-text" });
    expect(warnings).toEqual(["moderation_unavailable"]);
    expect(JSON.stringify(warnings)).not.toContain("CANARY");
  });
});

describe("the moderation client", () => {
  // Moderation answers with the queue item of contracts/moderation (the answer was an unchecked object before Part 7).
  const queueItemExample = (JSON.parse(readFileSync(`${repoRoot}/contracts/moderation/examples/queue-submit.valid.json`, "utf8")) as { response: unknown[] }).response[0];
  const item = { sourceType: "message", sourceId: "abc", text: "t", status: "held", reason: "spam_model", priority: "normal" } as const;

  it("T-COM-010: [community] the item goes to POST /internal/v1/queue with the community token and fails on a refusal or a bad body", async () => {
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
