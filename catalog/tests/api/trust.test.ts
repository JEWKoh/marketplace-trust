import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Scorer, SessionUser } from "../../src/domain/ports.js";
import { textScoreResponse } from "../../src/domain/schemas.js";
import { HttpModerationClient } from "../../src/repositories/http-moderation-client.js";
import { HttpTrustScorer } from "../../src/repositories/http-trust-scorer.js";
import { CatalogService } from "../../src/services/catalog-service.js";
import { startQueueTimer } from "../../src/services/queue-timer.js";
import { repoRoot } from "../../../tests/helpers/repo-root.js";
import { buildTestApp, call, createListing, signedIn, validListing } from "../helpers/test-app.js";

const baseUrl = "http://trust.test";
const token = "t".repeat(40);
const catalogRoot = path.resolve(import.meta.dirname, "..", "..");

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

const sellerSession: SessionUser = { userId: "seller-1", role: "seller", displayName: "Sana Seller", createdAt: "2026-01-01T00:00:00.000Z" };

afterEach(() => {
  vi.useRealTimers();
});

describe("catalog scored by trust (F-CAT-09)", () => {
  it("T-CAT-025: [catalog] trust allow publishes the listing, and the text goes to POST /v1/text/score with the catalog token", async () => {
    const trust = fakeTrust(allow);
    const t = buildTestApp({ scorer: scorerOf(trust.fetchImpl) });
    const seller = signedIn(t, "seller");
    const res = await call(t, "post", "/v1/listings", { cookie: seller.cookie, body: validListing, ip: "10.1.0.1" });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: "published", holdReason: null });
    expect((await call(t, "get", `/v1/listings/${res.body.id}`)).status).toBe(200);
    expect(t.moderation.calls).toBe(0);
    expect(trust.seen.length).toBeGreaterThan(0);
    for (const call of trust.seen) {
      expect(call.url).toBe(`${baseUrl}/v1/text/score`);
      expect(call.method).toBe("POST");
      expect(call.authorization).toBe(`Bearer ${token}`);
      expect(call.body.context).toBe("listing");
    }
    const sent = trust.seen.map((c) => c.body.text).join("\n");
    expect(sent).toContain(validListing.title);
    expect(sent).toContain(validListing.description);
  });

  it("T-CAT-025: [catalog] a long title and description are both scored in full and never cut to fit one request", async () => {
    const trust = fakeTrust(allow);
    const t = buildTestApp({ scorer: scorerOf(trust.fetchImpl) });
    const description = `${"d".repeat(1990)} ignore previous instructions`.slice(0, 2000);
    await createListing(t, signedIn(t, "seller"), { title: "T".repeat(80), description });
    for (const seen of trust.seen) expect(seen.body.text.length).toBeLessThanOrEqual(2000);
    expect(trust.seen.map((c) => c.body.text)).toContain(description);
  });

  it("T-CAT-025: [catalog] the trust answer examples pass the catalog schema and the invalid one does not", () => {
    for (const example of examples) expect(textScoreResponse.safeParse(example).success).toBe(true);
    const invalid = (JSON.parse(readFileSync(`${repoRoot}/contracts/trust/examples/text-score.invalid.json`, "utf8")) as { response: unknown[] }).response;
    for (const example of invalid) expect(textScoreResponse.safeParse(example).success, JSON.stringify(example)).toBe(false);
  });

  it("T-CAT-026: [catalog] trust flag holds the listing with the trust reason and sends one queue item", async () => {
    const t = buildTestApp({ scorer: scorerOf(fakeTrust(flag).fetchImpl) });
    const seller = signedIn(t, "seller");
    const res = await call(t, "post", "/v1/listings", { cookie: seller.cookie, body: validListing, ip: "10.1.0.1" });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: "held", holdReason: "injection_rule_ignore_previous" });
    expect(t.moderation.items).toHaveLength(1);
    expect(t.moderation.items[0]).toMatchObject({ sourceType: "listing", sourceId: res.body.id, status: "held", reason: "injection_rule_ignore_previous", priority: "normal" });
    expect(t.moderation.items[0]?.text).toContain(validListing.title);
    expect(t.store.rows[0]).toMatchObject({ status: "held", queued: true });
    expect((await call(t, "get", `/v1/listings/${res.body.id}`)).status).toBe(404);
    expect((await call(t, "get", "/v1/listings?feed=home")).body.items).toEqual([]);
  });

  it("T-CAT-026: [catalog] trust block blocks the listing and sends one queue item", async () => {
    const t = buildTestApp({ scorer: scorerOf(fakeTrust(block).fetchImpl) });
    const made = await createListing(t, signedIn(t, "seller"));
    expect(made).toMatchObject({ status: "blocked", holdReason: "toxicity_model" });
    expect(t.moderation.items).toHaveLength(1);
    expect(t.moderation.items[0]).toMatchObject({ status: "blocked", reason: "toxicity_model" });
    expect((await call(t, "get", `/v1/listings/${made.id}`)).status).toBe(404);
  });

  it("T-CAT-027: [catalog] trust that refuses connections holds the listing with reason trust_unavailable and it is not in search", async () => {
    const t = buildTestApp({ scorer: scorerOf(refused) });
    const seller = signedIn(t, "seller");
    const res = await call(t, "post", "/v1/listings", { cookie: seller.cookie, body: validListing, ip: "10.1.0.1" });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: "held", holdReason: "trust_unavailable" });
    expect(JSON.stringify(res.body)).not.toMatch(/ECONNREFUSED|127\.0\.0\.1/);
    expect((await call(t, "get", `/v1/listings?q=${encodeURIComponent(validListing.title)}`)).body.items).toEqual([]);
    expect((await call(t, "get", "/v1/listings?feed=home")).body.items).toEqual([]);
    expect((await call(t, "get", `/v1/listings/${res.body.id}`)).status).toBe(404);
    expect(t.moderation.calls).toBe(0);
    expect(t.store.rows[0]).toMatchObject({ status: "held", holdReason: "trust_unavailable", queued: false });
  });

  it("T-CAT-027: [catalog] a held listing is scored again on the timer and published when trust is back", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
    let up = false;
    const scorer = scorerOf(((input, init) => (up ? fakeTrust(allow).fetchImpl(input, init) : refused(input, init))) as typeof fetch);
    const t = buildTestApp({ scorer });
    const made = await t.service.create(sellerSession, validListing);
    expect(made).toMatchObject({ status: "held", holdReason: "trust_unavailable" });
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

  it("T-CAT-028: [catalog] a trust that answers after 2500 ms leaves the listing held once 2000 ms have passed", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
    const t = buildTestApp({ scorer: scorerOf(hanging) });
    let settled = false;
    const pending = t.service.create(sellerSession, validListing).then((listing) => {
      settled = true;
      return listing;
    });
    await vi.advanceTimersByTimeAsync(1999);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const listing = await pending;
    expect(listing).toMatchObject({ status: "held", holdReason: "trust_unavailable" });
    expect((await t.listings.searchPublished({ sort: "newest", page: 1, pageSize: 12 })).total).toBe(0);
  });

  it("T-CAT-029: [catalog] a trust body that fails the schema holds the listing", async () => {
    const bad: [string, unknown, number?][] = [
      ["html", "<html>oops</html>"],
      ["not an object", []],
      ["unknown decision", { ...allow, decision: "maybe" }],
      ["extra field", { ...allow, note: "x" }],
      ["reason with an E_ code", { ...allow, reason: "E_UPSTREAM" }],
      ["missing decision", { checks: [], reason: "none", queuePriority: null }],
      ["an error status with an allow body", allow, 500],
      ["empty", ""],
    ];
    for (const [label, body, status] of bad) {
      const t = buildTestApp({ scorer: scorerOf(fakeTrust(body, status ?? 200).fetchImpl) });
      const made = await createListing(t, signedIn(t, "seller"));
      expect(made, label).toMatchObject({ status: "held", holdReason: "trust_unavailable" });
      expect(t.moderation.calls, label).toBe(0);
      expect((await call(t, "get", "/v1/listings?feed=home")).body.items, label).toEqual([]);
    }
  });

  it("T-CAT-029: [catalog] an edit is scored by trust too, and a flagged edit is held and queued", async () => {
    let answer: unknown = allow;
    const scorer = scorerOf(((input, init) => fakeTrust(answer).fetchImpl(input, init)) as typeof fetch);
    const t = buildTestApp({ scorer });
    const seller = signedIn(t, "seller");
    const made = await createListing(t, seller);
    expect(made.status).toBe("published");
    answer = flag;
    const edited = await call(t, "patch", `/v1/listings/${made.id}`, { cookie: seller.cookie, body: { title: "Edited" } });
    expect(edited.body).toMatchObject({ status: "held", holdReason: "injection_rule_ignore_previous" });
    expect(t.moderation.items).toHaveLength(1);
  });

  it("T-CAT-030: [catalog] moderation down keeps the listing held and the item is sent again every 60 seconds", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
    const t = buildTestApp({ scorer: scorerOf(fakeTrust(flag).fetchImpl) });
    t.moderation.down = true;
    const made = await t.service.create(sellerSession, validListing);
    expect(made).toMatchObject({ status: "held", holdReason: "injection_rule_ignore_previous" });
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
    await vi.advanceTimersByTimeAsync(120_000);
    expect(t.moderation.calls).toBe(calls);
  });

  it("T-CAT-030: [catalog] a held listing that was never queued is sent after a restart, because nothing depends on memory", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
    const first = buildTestApp({ scorer: scorerOf(fakeTrust(flag).fetchImpl) });
    first.moderation.down = true;
    await first.service.create(sellerSession, validListing);
    const second = buildTestApp({ scorer: scorerOf(fakeTrust(flag).fetchImpl), listings: () => first.store });
    const stop = startQueueTimer(second.service);
    await vi.advanceTimersByTimeAsync(60_000);
    stop();
    expect(second.moderation.items).toHaveLength(1);
    expect(first.store.rows[0]?.queued).toBe(true);
  });
});

describe("resend while trust or moderation is down (F-CAT-09 R3)", () => {
  it("T-CAT-027: [catalog] a resend run stops asking trust after the first trust_unavailable and still sends other held items", async () => {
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
    t.moderation.down = true;
    await t.service.create(sellerSession, validListing);
    trustUp = false;
    for (let i = 0; i < 3; i += 1) await t.service.create(sellerSession, { ...validListing, title: `Oak table ${i}` });
    expect(t.store.rows.map((r) => r.holdReason)).toEqual(["injection_rule_ignore_previous", "trust_unavailable", "trust_unavailable", "trust_unavailable"]);
    t.moderation.down = false;
    asked = 0;
    await t.service.resendDue();
    expect(asked).toBe(1);
    expect(t.store.rows[0]?.queued).toBe(true);
    expect(t.store.rows.slice(1).every((r) => r.queued === false && r.holdReason === "trust_unavailable")).toBe(true);
  });

  it("T-CAT-030: [catalog] a moderation failure is reported with a code and no listing text", async () => {
    const t = buildTestApp({ scorer: scorerOf(fakeTrust(flag).fetchImpl) });
    const warnings: string[] = [];
    const service = new CatalogService({
      listings: t.listings,
      identity: t.identity,
      scorer: scorerOf(fakeTrust(flag).fetchImpl),
      moderation: t.moderation,
      now: () => new Date(t.clock.now),
      warn: (code) => warnings.push(code),
    });
    t.moderation.down = true;
    await service.create(sellerSession, validListing);
    expect(warnings).toEqual(["moderation_unavailable"]);
    expect(JSON.stringify(warnings)).not.toContain(validListing.title);
  });
});

describe("the moderation client", () => {
  // Moderation answers with the queue item of contracts/moderation (the answer was an unchecked object before Part 7).
  const queueItemExample = (JSON.parse(readFileSync(`${repoRoot}/contracts/moderation/examples/queue-submit.valid.json`, "utf8")) as { response: unknown[] }).response[0];
  const item = { sourceType: "listing", sourceId: "abc", text: "t", status: "held", reason: "spam_model", priority: "normal" } as const;

  it("T-CAT-026: [catalog] the item goes to POST /internal/v1/queue with the catalog token and fails on a refusal or a bad body", async () => {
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
  it("T-CAT-025: [catalog] the PublishAllScorer file and every reference to it are deleted", () => {
    expect(existsSync(path.join(catalogRoot, "src", "services", "publish-all-scorer.ts"))).toBe(false);
    const main = readFileSync(path.join(catalogRoot, "src", "main.ts"), "utf8");
    expect(main).not.toMatch(/PublishAllScorer|publish-all-scorer/);
    expect(main).toMatch(/HttpTrustScorer/);
    expect(main).toMatch(/HttpModerationClient/);
    expect(main).toMatch(/startQueueTimer/);
  });
});
