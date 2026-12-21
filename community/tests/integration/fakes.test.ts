import { describe, expect, it } from "vitest";
import type { Scorer } from "../../src/domain/ports.js";
import type { MemoryMessageRepository } from "../helpers/memory-messages.js";
import { buildTestApp, call, listingOf, replyAs, sendMessage, signedIn, threadPath, type BuildOptions } from "../helpers/test-app.js";
import { messageStoreSuite } from "../helpers/message-store-suite.js";
import { reviewStoreSuite } from "../helpers/review-store-suite.js";
import { MemoryReviewRepository } from "../helpers/memory-reviews.js";

messageStoreSuite("memory fake", async () => {
  const t = buildTestApp();
  return { harness: t, messages: t.store, close: async () => {} };
});

reviewStoreSuite("memory fake", async () => ({ reviews: new MemoryReviewRepository(), close: async () => {} }));

describe("health (NF-OBS-02)", () => {
  it("T-OBS-004: [community] health answers 503 when the database does not answer", async () => {
    const t = buildTestApp({
      checkDatabase: async () => {
        throw new Error("connection refused at 127.0.0.1:5432 password=hunter2");
      },
    });
    const res = await call(t, "get", "/health", { caller: null });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("E_UPSTREAM");
    expect(JSON.stringify(res.body)).not.toMatch(/hunter2|127\.0\.0\.1|refused/);
    expect(t.logs.join("\n")).not.toMatch(/hunter2|127\.0\.0\.1|refused/);
  });
});

describe("a service that is needed is down (F-COM-01, NF-ZT-05)", () => {
  it("T-COM-004: [community] catalog down is E_UPSTREAM and nothing is saved", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    t.catalog.down = true;
    const res = await call(t, "post", "/v1/messages", { cookie: buyer.cookie, body: { listingId: mug.id, body: "Hello" } });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("E_UPSTREAM");
    expect(t.store.rows).toHaveLength(0);
    expect(t.scorerCalls).toHaveLength(0);
    t.catalog.down = false;
    expect((await call(t, "post", "/v1/messages", { cookie: buyer.cookie, body: { listingId: mug.id, body: "Hello" } })).status).toBe(201);
    expect(t.store.rows).toHaveLength(1);
  });

  it("T-COM-004: [community] identity down is E_UPSTREAM on every user page, and existing threads are still read once identity is back", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    await sendMessage(t, buyer, mug);
    t.identity.down = true;
    for (const [method, path] of [["get", "/v1/inbox"], ["get", threadPath(mug.id, buyer.userId)], ["post", "/v1/messages"]] as const) {
      const res = await call(t, method, path, { cookie: buyer.cookie, body: method === "post" ? { listingId: mug.id, body: "Hello" } : undefined });
      expect(res.status, path).toBe(503);
      expect(res.body.error.code).toBe("E_UPSTREAM");
    }
    expect(t.store.rows).toHaveLength(1);
    t.identity.down = false;
    expect((await call(t, "get", threadPath(mug.id, buyer.userId), { cookie: buyer.cookie })).status).toBe(200);
  });

  it("T-COM-004: [community] catalog down does not stop reading an existing thread", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    await sendMessage(t, buyer, mug);
    t.catalog.down = true;
    expect((await call(t, "get", threadPath(mug.id, buyer.userId), { cookie: seller.cookie })).status).toBe(200);
    expect((await call(t, "get", "/v1/inbox", { cookie: seller.cookie })).status).toBe(200);
    const reply = await call(t, "post", "/v1/messages", { cookie: seller.cookie, body: { listingId: mug.id, buyerId: buyer.userId, body: "Yes" } });
    expect(reply.status).toBe(503);
  });

  it("T-COM-004: [community] a store that fails while saving leaves no message and answers E_INTERNAL", async () => {
    const t = buildTestApp({
      messages: (store) => {
        const broken = Object.create(store) as typeof store;
        broken.insertPending = async () => {
          throw new Error("disk full");
        };
        return broken;
      },
    });
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const res = await call(t, "post", "/v1/messages", { cookie: buyer.cookie, body: { listingId: listingOf(t, seller).id, body: "Hello" } });
    expect(res.status).toBe(500);
    expect(t.store.rows).toHaveLength(0);
  });
});

describe("a bad answer from the scorer keeps the message held (NF-ZT-05)", () => {
  const bad: [string, unknown][] = [
    ["not an object", "published"],
    ["nothing", undefined],
    ["unknown status", { status: "maybe", holdReason: null }],
    ["pending is not a decision", { status: "pending", holdReason: null }],
    ["published with a reason", { status: "published", holdReason: "spam_model" }],
    ["held without a reason", { status: "held", holdReason: null }],
    ["extra field", { status: "published", holdReason: null, note: "x" }],
  ];

  it("T-ZT-010: [community] a scorer answer that fails its schema leaves the message held with reason trust_unavailable", async () => {
    for (const [label, answer] of bad) {
      const scorer: Scorer = { score: async () => answer as never };
      const t = buildTestApp({ scorer });
      const seller = signedIn(t, "seller");
      const buyer = signedIn(t, "buyer");
      const mug = listingOf(t, seller);
      const res = await call(t, "post", "/v1/messages", { cookie: buyer.cookie, body: { listingId: mug.id, body: "Hello" } });
      expect(res.status, label).toBe(201);
      expect(res.body.status, label).toBe("held");
      expect(t.store.rows[0], label).toMatchObject({ status: "held", holdReason: "trust_unavailable", queued: false });
      expect((await call(t, "get", "/v1/inbox", { cookie: seller.cookie })).body.items, label).toEqual([]);
    }
  });

  it("T-ZT-010: [community] a scorer that throws leaves the message held and it can be published by moderation", async () => {
    const scorer: Scorer = { score: async () => Promise.reject(new Error("down")) };
    const t = buildTestApp({ scorer });
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    const made = await sendMessage(t, buyer, mug);
    expect(made.status).toBe("held");
    const ok = await call(t, "patch", `/internal/v1/messages/${made.id}/status`, { caller: "moderation", body: { status: "published" } });
    expect(ok.body).toMatchObject({ status: "published", holdReason: null });
    const reply = await replyAs(t, seller, buyer, mug);
    expect(reply.status).toBe("held");
  });
});

describe("a message left pending by a failed update is scored later (NF-ZT-05)", () => {
  /** The first update of a pending message fails, the way a store failure after the insert would. */
  function failFirstUpdate(store: MemoryMessageRepository): MemoryMessageRepository {
    const broken = Object.create(store) as MemoryMessageRepository;
    let failed = false;
    broken.transition = async (id, from, to, reason) => {
      if (from === "pending" && !failed) {
        failed = true;
        throw new Error("connection lost");
      }
      return store.transition(id, from, to, reason);
    };
    return broken;
  }

  async function stuck(options: BuildOptions = {}) {
    const t = buildTestApp({ ...options, messages: failFirstUpdate });
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    const res = await call(t, "post", "/v1/messages", { cookie: buyer.cookie, body: { listingId: mug.id, body: "Hello" } });
    expect(res.status).toBe(500);
    expect(t.store.rows).toHaveLength(1);
    expect(t.store.rows[0]).toMatchObject({ status: "pending" });
    expect((await call(t, "get", "/v1/inbox", { cookie: seller.cookie })).body.items).toEqual([]);
    return { t, seller, buyer, mug };
  }

  it("T-ZT-011: [community] a stale pending message is scored and published by the next resend", async () => {
    const { t, seller } = await stuck();
    t.clock.now += 61_000;
    await t.service.resendDue();
    expect(t.store.rows[0]).toMatchObject({ status: "published", holdReason: null });
    expect((await call(t, "get", "/v1/inbox", { cookie: seller.cookie })).body.items).toHaveLength(1);
  });

  it("T-ZT-011: [community] a stale pending message that the scorer holds goes to moderation", async () => {
    const { t } = await stuck({ scorer: { score: async () => ({ status: "held", holdReason: "spam_model" }) } });
    t.clock.now += 61_000;
    await t.service.resendDue();
    expect(t.store.rows[0]).toMatchObject({ status: "held", holdReason: "spam_model", queued: true });
    expect(t.moderation.items).toHaveLength(1);
  });

  it("T-ZT-011: [community] a pending message younger than 60 seconds is left alone", async () => {
    const { t } = await stuck();
    t.clock.now += 30_000;
    await t.service.resendDue();
    expect(t.store.rows[0]).toMatchObject({ status: "pending" });
  });

  it("T-ZT-011: [community] a stale pending message that trust cannot score is held, never published", async () => {
    const { t, seller } = await stuck({ scorer: { score: async () => Promise.reject(new Error("down")) } });
    t.clock.now += 61_000;
    await t.service.resendDue();
    expect(t.store.rows[0]).toMatchObject({ status: "held", holdReason: "trust_unavailable" });
    expect((await call(t, "get", "/v1/inbox", { cookie: seller.cookie })).body.items).toEqual([]);
  });
});
