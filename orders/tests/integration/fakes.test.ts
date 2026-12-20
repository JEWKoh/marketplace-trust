import { describe, expect, it } from "vitest";
import type { Scorer } from "../../src/domain/ports.js";
import { buildTestApp, call, listingOf, orderBody, placeOrder, signedIn } from "../helpers/test-app.js";
import { orderStoreSuite } from "../helpers/order-store-suite.js";

orderStoreSuite("memory fake", async () => {
  const t = buildTestApp();
  return { harness: t, orders: t.store, close: async () => {} };
});

describe("health (NF-OBS-02)", () => {
  it("T-OBS-004: [orders] health answers 503 when the database does not answer", async () => {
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

describe("a service that is needed is down (F-ORD-01, NF-ZT-05)", () => {
  it("T-ORD-004: [orders] catalog down is E_UPSTREAM and nothing is saved", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    t.catalog.down = true;
    const res = await call(t, "post", "/v1/orders", { cookie: buyer.cookie, body: orderBody([mug]) });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("E_UPSTREAM");
    expect(t.store.rows).toHaveLength(0);
    expect(t.scorerCalls).toHaveLength(0);
    t.catalog.down = false;
    expect((await call(t, "post", "/v1/orders", { cookie: buyer.cookie, body: orderBody([mug]) })).status).toBe(201);
    expect(t.store.rows).toHaveLength(1);
  });

  it("T-ORD-004: [orders] identity down makes every order page E_UPSTREAM and history needs identity only", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    const made = await placeOrder(t, buyer, [mug]);
    t.catalog.down = true;
    expect((await call(t, "get", "/v1/orders", { cookie: buyer.cookie })).status).toBe(200);
    expect((await call(t, "get", `/v1/orders/${made.id}`, { cookie: buyer.cookie })).status).toBe(200);
    t.catalog.down = false;
    t.identity.down = true;
    for (const [method, path] of [["get", "/v1/orders"], ["get", `/v1/orders/${made.id}`], ["get", "/v1/seller/orders"], ["post", "/v1/orders"]] as const) {
      const res = await call(t, method, path, { cookie: buyer.cookie, body: method === "post" ? orderBody([mug]) : undefined });
      expect(res.status, path).toBe(503);
      expect(res.body.error.code).toBe("E_UPSTREAM");
    }
    expect(t.store.rows).toHaveLength(1);
    // internal endpoints need no session, so they still answer
    const eligible = await call(t, "get", `/internal/v1/eligibility?buyerId=${buyer.userId}&listingId=${mug.id}`, { caller: "community" });
    expect(eligible.body).toEqual({ eligible: true });
  });

  it("T-ORD-004: [orders] a store that fails while saving leaves no order and answers E_INTERNAL", async () => {
    const t = buildTestApp({
      orders: (store) => {
        const broken = Object.create(store) as typeof store;
        broken.insertPending = async () => {
          throw new Error("disk full");
        };
        return broken;
      },
    });
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const res = await call(t, "post", "/v1/orders", { cookie: buyer.cookie, body: orderBody([listingOf(t, seller)]) });
    expect(res.status).toBe(500);
    expect(t.store.rows).toHaveLength(0);
  });
});

describe("a bad answer from the scorer keeps the order held (NF-ZT-05)", () => {
  const bad: [string, unknown][] = [
    ["not an object", "published"],
    ["nothing", undefined],
    ["unknown status", { status: "maybe", holdReason: null }],
    ["pending is not a decision", { status: "pending", holdReason: null }],
    ["published with a reason", { status: "published", holdReason: "fraud_high" }],
    ["held without a reason", { status: "held", holdReason: null }],
    ["extra field", { status: "published", holdReason: null, note: "x" }],
  ];

  it("T-ZT-010: [orders] a scorer answer that fails its schema leaves the order held with reason trust_unavailable", async () => {
    for (const [label, answer] of bad) {
      const scorer: Scorer = { score: async () => answer as never };
      const t = buildTestApp({ scorer });
      const seller = signedIn(t, "seller");
      const buyer = signedIn(t, "buyer");
      const res = await call(t, "post", "/v1/orders", { cookie: buyer.cookie, body: orderBody([listingOf(t, seller)]) });
      expect(res.status, label).toBe(201);
      expect(res.body.status, label).toBe("held");
      expect(t.store.rows[0], label).toMatchObject({ status: "held", holdReason: "trust_unavailable", queued: false });
      expect((await call(t, "get", "/v1/seller/orders", { cookie: seller.cookie })).body.items, label).toEqual([]);
    }
  });

  it("T-ZT-010: [orders] a scorer that throws leaves the order held and it can be confirmed by moderation", async () => {
    const scorer: Scorer = { score: async () => Promise.reject(new Error("down")) };
    const t = buildTestApp({ scorer });
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const made = await placeOrder(t, buyer, [listingOf(t, seller)]);
    expect(made.status).toBe("held");
    const ok = await call(t, "patch", `/internal/v1/orders/${made.id}/status`, { caller: "moderation", body: { status: "published" } });
    expect(ok.body).toMatchObject({ status: "published", holdReason: null });
  });
});
