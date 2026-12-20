import { describe, expect, it } from "vitest";
import * as eligibilityContract from "../../../contracts/orders/eligibility.schema.js";
import * as byIdContract from "../../../contracts/orders/order-by-id.schema.js";
import * as createContract from "../../../contracts/orders/order-create.schema.js";
import * as statusContract from "../../../contracts/orders/order-status.schema.js";
import * as listContract from "../../../contracts/orders/orders-list.schema.js";
import * as sellerContract from "../../../contracts/orders/seller-orders.schema.js";
import { errorBodySchema } from "../../../contracts/errors.js";
import type { Scorer } from "../../src/domain/ports.js";
import { buildTestApp, call, listingOf, orderBody, placeOrder, signedIn, validAddress } from "../helpers/test-app.js";

/** Holds every order over 10000 cents and publishes the rest. */
const bigOrdersHeld: Scorer = {
  score: async ({ totalCents }) => (totalCents > 10000 ? { status: "held", holdReason: "fraud_high" } : { status: "published", holdReason: null }),
};

/** Every property name in a value, however deep. */
function allKeys(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(allKeys);
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, inner]) => [key, ...allKeys(inner)]);
}

const ids = (body: { items: { id: string }[] }): string[] => body.items.map((item) => item.id);

describe("place an order (F-ORD-01)", () => {
  it("T-ORD-001: [orders] the order is saved with the prices of catalog and a server side total", async () => {
    const t = buildTestApp();
    const seller1 = signedIn(t, "seller", "Sana Seller");
    const seller2 = signedIn(t, "seller", "Sam Seller");
    const buyer = signedIn(t, "buyer", "Bea Buyer");
    const mug = listingOf(t, seller1, { title: "Stoneware Mug", priceCents: 1800 });
    const lamp = listingOf(t, seller2, { title: "Table Lamp", priceCents: 4500 });
    const res = await call(t, "post", "/v1/orders", { cookie: buyer.cookie, body: orderBody([{ listingId: mug.id, quantity: 2 }, { listingId: lamp.id }]) });
    expect(res.status).toBe(201);
    const body = createContract.responseSchema.parse(res.body);
    expect(body.totalCents).toBe(2 * 1800 + 4500);
    expect(body.status).toBe("published");
    expect(body.lines).toEqual([
      { listingId: mug.id, sellerId: seller1.userId, title: "Stoneware Mug", unitPriceCents: 1800, quantity: 2 },
      { listingId: lamp.id, sellerId: seller2.userId, title: "Table Lamp", unitPriceCents: 4500, quantity: 1 },
    ]);
    expect(body.address).toEqual(validAddress);
    expect(body.orderNumber).toBeGreaterThan(0);
    expect(t.store.rows).toHaveLength(1);
    expect(t.store.rows[0]).toMatchObject({ buyerId: buyer.userId, buyerName: "Bea Buyer", totalCents: 8100, status: "published", queued: false });
    expect(t.scorerCalls).toHaveLength(1);
  });

  it("T-ORD-001: [orders] a later price change in catalog does not change the saved order and any signed in role may order", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const mug = listingOf(t, seller, { priceCents: 1800 });
    const buyer = signedIn(t, "buyer");
    const made = await placeOrder(t, buyer, [{ listingId: mug.id }]);
    t.catalog.listings.set(mug.id, { ...mug, priceCents: 9900 });
    const read = await call(t, "get", `/v1/orders/${made.id}`, { cookie: buyer.cookie });
    expect(read.body.totalCents).toBe(1800);
    expect(read.body.lines[0].unitPriceCents).toBe(1800);
    const otherSeller = signedIn(t, "seller");
    const moderator = signedIn(t, "moderator");
    expect((await call(t, "post", "/v1/orders", { cookie: otherSeller.cookie, body: orderBody([{ listingId: mug.id }]) })).status).toBe(201);
    expect((await call(t, "post", "/v1/orders", { cookie: moderator.cookie, body: orderBody([{ listingId: mug.id }]) })).status).toBe(201);
    expect((await call(t, "post", "/v1/orders", { body: orderBody([{ listingId: mug.id }]) })).status).toBe(401);
  });

  it("T-ORD-001: [orders] ten lines of quantity ten are accepted and the total is the sum", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const lines = Array.from({ length: 10 }, (_unused, index) => ({ listingId: listingOf(t, seller, { priceCents: 100 + index * 100 }).id, quantity: 10 }));
    const res = await call(t, "post", "/v1/orders", { cookie: buyer.cookie, body: orderBody(lines) });
    expect(res.status).toBe(201);
    expect(res.body.totalCents).toBe(10 * (100 + 200 + 300 + 400 + 500 + 600 + 700 + 800 + 900 + 1000));
  });

  it("T-ORD-002: [orders] a price, total, buyer or seller field is E_VALIDATION and nothing is saved", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    const line = { listingId: mug.id, quantity: 1 };
    const bodies: unknown[] = [
      orderBody([mug], { totalCents: 1 }),
      orderBody([mug], { total: 1 }),
      orderBody([mug], { priceCents: 1 }),
      orderBody([mug], { buyerId: "u9" }),
      orderBody([mug], { status: "published" }),
      { ...orderBody([mug]), lines: [{ ...line, priceCents: 1 }] },
      { ...orderBody([mug]), lines: [{ ...line, unitPriceCents: 1 }] },
      { ...orderBody([mug]), lines: [{ ...line, sellerId: "u9" }] },
    ];
    for (const body of bodies) {
      const res = await call(t, "post", "/v1/orders", { cookie: buyer.cookie, body });
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.body.error.code).toBe("E_VALIDATION");
    }
    expect(t.store.rows).toHaveLength(0);
    expect(t.catalog.calls).toEqual([]);
  });

  it("T-ORD-003: [orders] ordering a listing of your own is E_FORBIDDEN and nothing is saved", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const other = signedIn(t, "seller");
    const own = listingOf(t, seller);
    const theirs = listingOf(t, other);
    const alone = await call(t, "post", "/v1/orders", { cookie: seller.cookie, body: orderBody([own]) });
    expect(alone.status).toBe(403);
    expect(alone.body.error.code).toBe("E_FORBIDDEN");
    const mixed = await call(t, "post", "/v1/orders", { cookie: seller.cookie, body: orderBody([theirs, own]) });
    expect(mixed.status).toBe(403);
    expect(t.store.rows).toHaveLength(0);
    expect((await call(t, "post", "/v1/orders", { cookie: seller.cookie, body: orderBody([theirs]) })).status).toBe(201);
  });

  it("T-ORD-003: [orders] a listing that is not published or does not exist is E_VALIDATION and nothing is saved", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const ok = listingOf(t, seller);
    for (const status of ["pending", "held", "blocked"] as const) {
      const hidden = listingOf(t, seller, { status });
      const res = await call(t, "post", "/v1/orders", { cookie: buyer.cookie, body: orderBody([ok, hidden]) });
      expect(res.status, status).toBe(400);
      expect(res.body.error.code).toBe("E_VALIDATION");
    }
    const missing = await call(t, "post", "/v1/orders", { cookie: buyer.cookie, body: orderBody([{ listingId: "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e" }]) });
    expect(missing.status).toBe(400);
    expect(t.store.rows).toHaveLength(0);
  });

  it("T-ORD-005: [orders] the demo payment method is accepted and no payment data is stored", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    const res = await call(t, "post", "/v1/orders", { cookie: buyer.cookie, body: orderBody([mug], { payment: { method: "demo" } }) });
    expect(res.status).toBe(201);
    expect(allKeys(res.body).filter((key) => /payment|card|method|cvc/i.test(key))).toEqual([]);
    expect(allKeys(t.store.rows[0]).filter((key) => /payment|card|method|cvc/i.test(key))).toEqual([]);
  });

  it("T-ORD-006: [orders] a card-like field or another payment method is E_VALIDATION", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    const base = orderBody([mug]);
    const address = base["address"] as Record<string, unknown>;
    const bodies: unknown[] = [
      { ...base, cardNumber: "x" },
      { ...base, card: { number: "x" } },
      { ...base, cardholder: "Bea" },
      { ...base, payment: { method: "demo", cardNumber: "x" } },
      { ...base, payment: { method: "demo", cvc: "123" } },
      { ...base, payment: { method: "card" } },
      { ...base, payment: { method: "visa" } },
      { ...base, payment: { method: "DEMO" } },
      { ...base, payment: {} },
      { ...base, payment: "demo" },
      { ...base, address: { ...address, card_number: "x" } },
      { lines: base["lines"], address: base["address"] },
    ];
    for (const body of bodies) {
      const res = await call(t, "post", "/v1/orders", { cookie: buyer.cookie, body });
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.body.error.code).toBe("E_VALIDATION");
    }
    expect(t.store.rows).toHaveLength(0);
  });

  it("T-ORD-007: [orders] a value with 13 to 19 digits in a row is E_VALIDATION", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    for (const digits of ["1234567890123", "4111111111111111", "1234567890123456789", "12345678901234567890"]) {
      for (const field of ["name", "line1", "city", "postcode", "country"]) {
        const res = await call(t, "post", "/v1/orders", { cookie: buyer.cookie, body: orderBody([mug], { address: { ...validAddress, [field]: `Unit ${digits} B` } }) });
        expect(res.status, `${field} ${digits}`).toBe(400);
        expect(res.body.error.code).toBe("E_VALIDATION");
      }
    }
    const payment = await call(t, "post", "/v1/orders", { cookie: buyer.cookie, body: orderBody([mug], { payment: { method: "4111111111111111" } }) });
    expect(payment.status).toBe(400);
    expect(t.store.rows).toHaveLength(0);
    const twelve = await call(t, "post", "/v1/orders", { cookie: buyer.cookie, body: orderBody([mug], { address: { ...validAddress, line1: "Box 123456789012" } }) });
    expect(twelve.status).toBe(201);
    const spaced = await call(t, "post", "/v1/orders", { cookie: buyer.cookie, body: orderBody([mug], { address: { ...validAddress, line1: "Box 123456 789012 345" } }) });
    expect(spaced.status).toBe(201);
  });
});

describe("order history and detail (F-ORD-03)", () => {
  it("T-ORD-008: [orders] a buyer with 3 orders gets them newest first with lines, total and status", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const other = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    const first = await placeOrder(t, buyer, [{ listingId: mug.id }]);
    await placeOrder(t, other, [{ listingId: mug.id }]);
    const second = await placeOrder(t, buyer, [{ listingId: mug.id, quantity: 2 }]);
    const third = await placeOrder(t, buyer, [{ listingId: mug.id, quantity: 3 }]);
    const res = await call(t, "get", "/v1/orders", { cookie: buyer.cookie });
    expect(res.status).toBe(200);
    const body = listContract.responseSchema.parse(res.body);
    expect(ids(body)).toEqual([third.id, second.id, first.id]);
    expect(body).toMatchObject({ page: 1, pageSize: 20, total: 3 });
    expect(body.items.map((o) => o.totalCents)).toEqual([5400, 3600, 1800]);
    expect(body.items.every((o) => o.status === "published" && o.lines.length === 1)).toBe(true);
  });

  it("T-ORD-008: [orders] history has 20 orders per page and the page parameter is checked", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    const made: string[] = [];
    for (let i = 0; i < 21; i += 1) made.push((await placeOrder(t, buyer, [{ listingId: mug.id }])).id);
    const one = await call(t, "get", "/v1/orders", { cookie: buyer.cookie });
    expect(one.body.items).toHaveLength(20);
    expect(one.body.total).toBe(21);
    const two = await call(t, "get", "/v1/orders?page=2", { cookie: buyer.cookie });
    expect(ids(two.body)).toEqual([made[0]]);
    expect((await call(t, "get", "/v1/orders?page=0", { cookie: buyer.cookie })).status).toBe(400);
    expect((await call(t, "get", "/v1/orders?page=x", { cookie: buyer.cookie })).status).toBe(400);
    expect((await call(t, "get", "/v1/orders?page=9", { cookie: buyer.cookie })).body.items).toEqual([]);
    expect((await call(t, "get", "/v1/orders")).status).toBe(401);
    const empty = await call(t, "get", "/v1/orders", { cookie: signedIn(t).cookie });
    expect(empty.body).toEqual({ items: [], page: 1, pageSize: 20, total: 0 });
  });

  it("T-ORD-009: [orders] another buyer's order is E_NOT_FOUND and the owner reads it", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyerA = signedIn(t, "buyer");
    const buyerB = signedIn(t, "buyer");
    const made = await placeOrder(t, buyerA, [{ listingId: listingOf(t, seller).id }]);
    const refused = await call(t, "get", `/v1/orders/${made.id}`, { cookie: buyerB.cookie });
    expect(refused.status).toBe(404);
    expect(errorBodySchema.parse(refused.body).error.code).toBe("E_NOT_FOUND");
    const sellerRead = await call(t, "get", `/v1/orders/${made.id}`, { cookie: seller.cookie });
    expect(sellerRead.status).toBe(404);
    const own = await call(t, "get", `/v1/orders/${made.id}`, { cookie: buyerA.cookie });
    expect(own.status).toBe(200);
    expect(byIdContract.responseSchema.parse(own.body).id).toBe(made.id);
    expect((await call(t, "get", "/v1/orders/3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e", { cookie: buyerA.cookie })).status).toBe(404);
    expect((await call(t, "get", "/v1/orders/not-a-uuid", { cookie: buyerA.cookie })).status).toBe(400);
    expect((await call(t, "get", `/v1/orders/${made.id}`)).status).toBe(401);
  });
});

describe("seller order view (F-ORD-04)", () => {
  it("T-ORD-010: [orders] a seller sees only the lines of own listings with the buyer name and status", async () => {
    const t = buildTestApp();
    const sellerA = signedIn(t, "seller", "Sana Seller");
    const sellerB = signedIn(t, "seller", "Sam Seller");
    const buyer = signedIn(t, "buyer", "Bea Buyer");
    const mug = listingOf(t, sellerA, { title: "Mug A", priceCents: 1800 });
    const teapot = listingOf(t, sellerA, { title: "Teapot A", priceCents: 3400 });
    const lamp = listingOf(t, sellerB, { title: "Lamp B", priceCents: 4500 });
    const mixed = await placeOrder(t, buyer, [{ listingId: mug.id, quantity: 2 }, { listingId: lamp.id }, { listingId: teapot.id }]);
    const onlyB = await placeOrder(t, buyer, [{ listingId: lamp.id }]);
    const a = await call(t, "get", "/v1/seller/orders", { cookie: sellerA.cookie });
    expect(a.status).toBe(200);
    const bodyA = sellerContract.responseSchema.parse(a.body);
    expect(ids(bodyA)).toEqual([mixed.id]);
    expect(bodyA.items[0]).toMatchObject({ buyerName: "Bea Buyer", status: "published" });
    expect(bodyA.items[0]?.lines).toEqual([
      { listingId: mug.id, title: "Mug A", unitPriceCents: 1800, quantity: 2 },
      { listingId: teapot.id, title: "Teapot A", unitPriceCents: 3400, quantity: 1 },
    ]);
    const b = sellerContract.responseSchema.parse((await call(t, "get", "/v1/seller/orders", { cookie: sellerB.cookie })).body);
    expect(ids(b)).toEqual([onlyB.id, mixed.id]);
    expect(b.items[1]?.lines).toEqual([{ listingId: lamp.id, title: "Lamp B", unitPriceCents: 4500, quantity: 1 }]);
    expect(b.total).toBe(2);
    const none = await call(t, "get", "/v1/seller/orders", { cookie: signedIn(t, "seller").cookie });
    expect(none.body).toEqual({ items: [], page: 1, pageSize: 20, total: 0 });
  });

  it("T-ORD-010: [orders] a caller who is not a seller gets E_FORBIDDEN", async () => {
    const t = buildTestApp();
    for (const role of ["buyer", "moderator"] as const) {
      const res = await call(t, "get", "/v1/seller/orders", { cookie: signedIn(t, role).cookie });
      expect(res.status, role).toBe(403);
      expect(res.body.error.code).toBe("E_FORBIDDEN");
    }
    expect((await call(t, "get", "/v1/seller/orders")).status).toBe(401);
  });

  it("T-ORD-011: [orders] the seller view never holds the address, the buyer id or payment data", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer", "Bea Buyer");
    await placeOrder(t, buyer, [{ listingId: listingOf(t, seller).id }]);
    const res = await call(t, "get", "/v1/seller/orders", { cookie: seller.cookie });
    expect(res.body.items).toHaveLength(1);
    const text = JSON.stringify(res.body);
    // The buyer's display name is part of the view (F-ORD-04), so it is not in the list of leaks.
    for (const leak of [validAddress.line1, validAddress.city, validAddress.postcode, validAddress.country, "address", "line1", "postcode", buyer.userId, "buyerId", "payment"]) expect(text).not.toContain(leak);
    expect(Object.keys(res.body.items[0]).sort()).toEqual(["buyerName", "createdAt", "id", "lines", "orderNumber", "status"]);
  });
});

describe("eligibility check for reviews (F-ORD-05)", () => {
  const ask = (t: ReturnType<typeof buildTestApp>, buyerId: string, listingId: string, caller: "community" | "web" | "moderation" = "community") =>
    call(t, "get", `/internal/v1/eligibility?buyerId=${encodeURIComponent(buyerId)}&listingId=${listingId}`, { caller });

  it("T-ORD-012: [orders] a buyer with a confirmed order for the listing is eligible", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const other = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    const lamp = listingOf(t, seller);
    await placeOrder(t, buyer, [{ listingId: mug.id }]);
    const yes = await ask(t, buyer.userId, mug.id);
    expect(yes.status).toBe(200);
    expect(eligibilityContract.responseSchema.parse(yes.body)).toEqual({ eligible: true });
    expect((await ask(t, buyer.userId, lamp.id)).body).toEqual({ eligible: false });
    expect((await ask(t, other.userId, mug.id)).body).toEqual({ eligible: false });
    expect((await ask(t, "nobody", mug.id)).body).toEqual({ eligible: false });
  });

  it("T-ORD-013: [orders] a held or blocked order does not make the buyer eligible", async () => {
    const t = buildTestApp({ scorer: bigOrdersHeld });
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const big = listingOf(t, seller, { priceCents: 50000 });
    const made = await placeOrder(t, buyer, [{ listingId: big.id }]);
    expect(made.status).toBe("held");
    expect((await ask(t, buyer.userId, big.id)).body).toEqual({ eligible: false });
    await call(t, "patch", `/internal/v1/orders/${made.id}/status`, { caller: "moderation", body: { status: "blocked" } });
    expect((await ask(t, buyer.userId, big.id)).body).toEqual({ eligible: false });
    await call(t, "patch", `/internal/v1/orders/${made.id}/status`, { caller: "moderation", body: { status: "published" } });
    expect((await ask(t, buyer.userId, big.id)).body).toEqual({ eligible: true });
  });

  it("T-ORD-014: [orders] every token except the community token is refused", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    await placeOrder(t, buyer, [{ listingId: mug.id }]);
    for (const caller of ["web", "moderation"] as const) {
      const res = await ask(t, buyer.userId, mug.id, caller);
      expect(res.status, caller).toBe(403);
      expect(res.body.error.code).toBe("E_FORBIDDEN");
      expect(JSON.stringify(res.body)).not.toContain("eligible");
    }
    const none = await call(t, "get", `/internal/v1/eligibility?buyerId=${buyer.userId}&listingId=${mug.id}`, { caller: null });
    expect(none.status).toBe(401);
    expect((await call(t, "get", "/internal/v1/eligibility?buyerId=u1", { caller: "community" })).status).toBe(400);
    expect((await call(t, "get", `/internal/v1/eligibility?buyerId=u1&listingId=${mug.id}&x=1`, { caller: "community" })).status).toBe(400);
    expect((await call(t, "get", "/internal/v1/eligibility?buyerId=u1&listingId=nope", { caller: "community" })).status).toBe(400);
  });
});

describe("internal status endpoint (F-ORD-07)", () => {
  it("T-ORD-020: [orders] moderation confirms a held order and a repeat is success", async () => {
    const t = buildTestApp({ scorer: bigOrdersHeld });
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const made = await placeOrder(t, buyer, [{ listingId: listingOf(t, seller, { priceCents: 50000 }).id }]);
    expect(made.status).toBe("held");
    expect(t.store.rows[0]).toMatchObject({ status: "held", holdReason: "fraud_high" });
    const ok = await call(t, "patch", `/internal/v1/orders/${made.id}/status`, { caller: "moderation", body: { status: "published" } });
    expect(ok.status).toBe(200);
    expect(statusContract.responseSchema.parse(ok.body)).toEqual({ id: made.id, status: "published", holdReason: null });
    const before = JSON.stringify(t.store.rows);
    const repeat = await call(t, "patch", `/internal/v1/orders/${made.id}/status`, { caller: "moderation", body: { status: "published" } });
    expect(repeat.status).toBe(200);
    expect(JSON.stringify(t.store.rows)).toBe(before);
    const read = await call(t, "get", `/v1/orders/${made.id}`, { cookie: buyer.cookie });
    expect(read.body.status).toBe("published");
  });

  it("T-ORD-020: [orders] only the allowed moves work, an unknown order is E_NOT_FOUND and the buyer sees no reason", async () => {
    const t = buildTestApp({ scorer: bigOrdersHeld });
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const made = await placeOrder(t, buyer, [{ listingId: listingOf(t, seller).id }]);
    const patch = (id: string, status: string) => call(t, "patch", `/internal/v1/orders/${id}/status`, { caller: "moderation", body: { status } });
    const blocked = await patch(made.id, "blocked");
    expect(blocked.body).toMatchObject({ status: "blocked" });
    expect((await patch(made.id, "published")).body).toMatchObject({ status: "published", holdReason: null });
    t.store.rows[0]!.status = "pending";
    const conflict = await patch(made.id, "published");
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe("E_CONFLICT");
    expect((await patch("3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e", "published")).status).toBe(404);
    expect((await patch("not-a-uuid", "published")).status).toBe(400);
    expect((await patch(made.id, "held")).status).toBe(400);
    t.store.rows[0]!.status = "held";
    t.store.rows[0]!.holdReason = "fraud_high";
    const seen = await call(t, "get", `/v1/orders/${made.id}`, { cookie: buyer.cookie });
    expect(seen.body.status).toBe("held");
    expect(JSON.stringify(seen.body)).not.toContain("fraud_high");
    expect(JSON.stringify(seen.body)).not.toContain("holdReason");
  });
});

describe("visibility and text (NF-FS-01, NF-SEC-11)", () => {
  it("T-FS-001: [orders] other users see nothing of a held or blocked order", async () => {
    const t = buildTestApp({ scorer: bigOrdersHeld });
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const other = signedIn(t, "buyer");
    const cheap = listingOf(t, seller, { priceCents: 1800 });
    const big = listingOf(t, seller, { priceCents: 50000 });
    const shown = await placeOrder(t, buyer, [{ listingId: cheap.id }]);
    const held = await placeOrder(t, buyer, [{ listingId: big.id }]);
    const blocked = await placeOrder(t, buyer, [{ listingId: big.id }]);
    await call(t, "patch", `/internal/v1/orders/${blocked.id}/status`, { caller: "moderation", body: { status: "blocked" } });
    const sellerList = await call(t, "get", "/v1/seller/orders", { cookie: seller.cookie });
    expect(ids(sellerList.body)).toEqual([shown.id]);
    expect(JSON.stringify(sellerList.body)).not.toContain(held.id);
    expect((await call(t, "get", "/v1/orders", { cookie: other.cookie })).body.items).toEqual([]);
    for (const id of [shown.id, held.id, blocked.id]) {
      expect((await call(t, "get", `/v1/orders/${id}`, { cookie: other.cookie })).status).toBe(404);
      expect((await call(t, "get", `/v1/orders/${id}`, { cookie: seller.cookie })).status).toBe(404);
    }
  });

  it("T-FS-002: [orders] the owner sees every status in words", async () => {
    const t = buildTestApp({ scorer: bigOrdersHeld });
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const cheap = listingOf(t, seller, { priceCents: 1800 });
    const big = listingOf(t, seller, { priceCents: 50000 });
    await placeOrder(t, buyer, [{ listingId: cheap.id }]);
    await placeOrder(t, buyer, [{ listingId: big.id }]);
    const third = await placeOrder(t, buyer, [{ listingId: big.id }]);
    await call(t, "patch", `/internal/v1/orders/${third.id}/status`, { caller: "moderation", body: { status: "blocked" } });
    const res = await call(t, "get", "/v1/orders", { cookie: buyer.cookie });
    expect(res.body.items.map((i: { status: string }) => i.status).sort()).toEqual(["blocked", "held", "published"]);
  });

  it("T-SEC-021: [orders] address text is stored and returned unchanged", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    const address = { name: `<script>alert("x")</script> & 'Bea' é`, line1: "<img src=x onerror=alert(1)>\n  12  Demo Street ", city: "Sample\ttown", postcode: "10115", country: "Demo Land" };
    const res = await call(t, "post", "/v1/orders", { cookie: buyer.cookie, body: orderBody([mug], { address }) });
    expect(res.status).toBe(201);
    expect(res.body.address).toEqual(address);
    expect(t.store.rows[0]?.address).toEqual(address);
    const read = await call(t, "get", `/v1/orders/${res.body.id}`, { cookie: buyer.cookie });
    expect(read.body.address).toEqual(address);
  });
});
