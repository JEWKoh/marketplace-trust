import { afterAll, describe, expect, it } from "vitest";
import type { NewOrder, OrderLineRecord, OrderRepository } from "../../src/domain/ports.js";
import { call, listingOf, orderBody, placeOrder, signedIn, validAddress, type Harness } from "./test-app.js";

export interface StoreUnderTest {
  harness: Harness;
  orders: OrderRepository;
  close: () => Promise<void>;
}

const newId = (n: number): string => `3f2b8c1e-5a0d-4e7b-9c36-${String(n).padStart(12, "0")}`;
const listingId = (n: number): string => `7c1d9e22-4b6f-4a58-8d0e-${String(n).padStart(12, "0")}`;

/**
 * One suite for the order store, run against the memory fake and against PostgreSQL (NF-COD-01).
 * Both must pass the same cases, so the fake cannot drift from the real store.
 */
export function orderStoreSuite(name: string, open: () => Promise<StoreUnderTest>): void {
  describe(`order store: ${name}`, () => {
    let opened: StoreUnderTest | undefined;
    const store = async (): Promise<StoreUnderTest> => {
      opened ??= await open();
      return opened;
    };
    afterAll(async () => {
      await opened?.close();
    });

    it(`T-COD-002: [orders] ${name} stores, reads, lists and changes orders the same way`, async () => {
      const { orders } = await store();
      const base = new Date("2026-12-01T10:00:00.000Z");
      const line = (n: number, sellerId: string, quantity = 1): OrderLineRecord => ({ listingId: listingId(n), sellerId, title: `Item ${n}`, unitPriceCents: 1000 * n, quantity });
      const order = (n: number, buyerId: string, lines: OrderLineRecord[]): NewOrder => ({
        id: newId(100 + n),
        buyerId,
        buyerName: `Buyer ${buyerId}`,
        totalCents: lines.reduce((sum, l) => sum + l.unitPriceCents * l.quantity, 0),
        address: { ...validAddress, name: `Name ${n}` },
        lines,
        createdAt: new Date(base.getTime() + n * 60_000),
      });
      const first = await orders.insertPending(order(1, "store-buyer", [line(1, "store-seller", 2), line(2, "other-seller")]));
      expect(first).toMatchObject({ id: newId(101), buyerId: "store-buyer", buyerName: "Buyer store-buyer", totalCents: 4000, status: "pending", holdReason: null, queued: false });
      expect(first.orderNumber).toBeGreaterThan(0);
      expect(first.createdAt.toISOString()).toBe("2026-12-01T10:01:00.000Z");
      expect(first.address).toEqual({ ...validAddress, name: "Name 1" });
      expect(first.lines).toEqual([line(1, "store-seller", 2), line(2, "other-seller")]);
      expect(await orders.findById(newId(999))).toBeNull();
      expect(await orders.findById(newId(101))).toEqual(first);
      const second = await orders.insertPending(order(2, "store-buyer", [line(3, "store-seller")]));
      const third = await orders.insertPending(order(3, "store-buyer", [line(4, "store-seller")]));
      await orders.insertPending(order(4, "second-buyer", [line(1, "store-seller")]));
      expect(second.orderNumber).toBeGreaterThan(first.orderNumber);
      expect(third.orderNumber).toBeGreaterThan(second.orderNumber);
      await expect(orders.insertPending(order(1, "store-buyer", [line(1, "store-seller")]))).rejects.toThrow();
      expect((await orders.findById(newId(101)))?.lines).toHaveLength(2);
      // pending is invisible to sellers and to the eligibility check
      expect((await orders.listSellerOrders("store-seller", 1, 20)).total).toBe(0);
      expect(await orders.hasConfirmedOrder("store-buyer", listingId(1))).toBe(false);
      expect(await orders.transition(newId(101), "held", "published", null)).toBeNull();
      expect(await orders.transition(newId(999), "pending", "published", null)).toBeNull();
      for (const n of [1, 2, 4]) expect((await orders.transition(newId(100 + n), "pending", "published", null))?.status).toBe("published");
      const held = await orders.transition(newId(103), "pending", "held", "fraud_high");
      expect(held).toMatchObject({ status: "held", holdReason: "fraud_high" });
      // buyer history, newest first, every status
      const all = await orders.listByBuyer("store-buyer", 1, 2);
      expect(all.total).toBe(3);
      expect(all.items.map((o) => o.id)).toEqual([newId(103), newId(102)]);
      expect(all.items[0]?.lines).toEqual([line(4, "store-seller")]);
      expect((await orders.listByBuyer("store-buyer", 2, 2)).items.map((o) => o.id)).toEqual([newId(101)]);
      expect((await orders.listByBuyer("nobody", 1, 20)).total).toBe(0);
      // seller view: published orders only, only the seller's lines
      const seen = await orders.listSellerOrders("store-seller", 1, 20);
      expect(seen.total).toBe(3);
      expect(seen.items.map((o) => o.id)).toEqual([newId(104), newId(102), newId(101)]);
      expect(seen.items[2]?.lines).toEqual([line(1, "store-seller", 2)]);
      expect(seen.items[2]).toMatchObject({ buyerName: "Buyer store-buyer", status: "published", orderNumber: first.orderNumber });
      expect((await orders.listSellerOrders("store-seller", 2, 2)).items.map((o) => o.id)).toEqual([newId(101)]);
      expect((await orders.listSellerOrders("other-seller", 1, 20)).items.map((o) => o.lines)).toEqual([[line(2, "other-seller")]]);
      expect((await orders.listSellerOrders("nobody", 1, 20)).total).toBe(0);
      // eligibility
      expect(await orders.hasConfirmedOrder("store-buyer", listingId(1))).toBe(true);
      expect(await orders.hasConfirmedOrder("store-buyer", listingId(4))).toBe(false);
      expect(await orders.hasConfirmedOrder("second-buyer", listingId(1))).toBe(true);
      expect(await orders.hasConfirmedOrder("second-buyer", listingId(3))).toBe(false);
      expect(await orders.hasConfirmedOrder("nobody", listingId(1))).toBe(false);
      expect((await orders.transition(newId(103), "held", "blocked", "fraud_high"))?.status).toBe("blocked");
      expect(await orders.hasConfirmedOrder("store-buyer", listingId(4))).toBe(false);
      // seed: new orders are published, existing ids change nothing
      const seeded = order(9, "seed-buyer", [line(5, "store-seller")]);
      expect(await orders.saveSeed([seeded, order(1, "store-buyer", [line(1, "store-seller")])])).toEqual({ orders: 1 });
      expect(await orders.saveSeed([seeded])).toEqual({ orders: 0 });
      expect((await orders.findById(newId(109)))?.status).toBe("published");
      expect((await orders.findById(newId(101)))?.lines).toHaveLength(2);
      expect((await orders.listByBuyer("seed-buyer", 1, 20)).total).toBe(1);
      await expect(orders.ping()).resolves.toBeUndefined();
    });

    it(`T-COD-002: [orders] ${name} keeps the fraud score, the queued flag and the buyer activity the same way`, async () => {
      const { orders } = await store();
      const base = new Date("2026-12-02T10:00:00.000Z");
      const line: OrderLineRecord = { listingId: listingId(50), sellerId: "queue-seller", title: "Queue item", unitPriceCents: 2500, quantity: 1 };
      const order = (n: number, country: string, minutes: number): NewOrder => ({
        id: newId(200 + n),
        buyerId: "queue-buyer",
        buyerName: "Queue Buyer",
        totalCents: 2500,
        address: { ...validAddress, country },
        lines: [{ ...line }],
        createdAt: new Date(base.getTime() + minutes * 60_000),
      });
      expect(await orders.buyerActivity("queue-buyer", base)).toEqual({ ordersSince: 0, lastCountry: null });
      for (const [n, country, minutes] of [[1, "Demo Land", 0], [2, "Demo Land", 10], [3, "Other Land", 20], [4, "Third Land", 30]] as const) await orders.insertPending(order(n, country, minutes));
      expect(await orders.buyerActivity("queue-buyer", new Date(base.getTime() + 10 * 60_000))).toEqual({ ordersSince: 3, lastCountry: "Third Land" });
      expect(await orders.buyerActivity("queue-buyer", new Date(base.getTime() + 31 * 60_000))).toEqual({ ordersSince: 0, lastCountry: "Third Land" });
      expect(await orders.buyerActivity("nobody-here", base)).toEqual({ ordersSince: 0, lastCountry: null });
      expect((await orders.findById(newId(201)))?.fraudScore).toBeNull();
      const held = await orders.transition(newId(201), "pending", "held", "fraud_cost_threshold", 0.5);
      expect(held).toMatchObject({ status: "held", holdReason: "fraud_cost_threshold", queued: false });
      expect(held?.fraudScore).toBeCloseTo(0.5, 5);
      const blocked = await orders.transition(newId(202), "pending", "blocked", "fraud_high", 0.93);
      expect(blocked?.fraudScore).toBeCloseTo(0.93, 5);
      await orders.transition(newId(203), "pending", "held", "trust_unavailable");
      expect((await orders.findById(newId(203)))?.fraudScore).toBeNull();
      await orders.transition(newId(204), "pending", "published", null);
      const due = (await orders.listUnqueued(1000)).filter((o) => o.buyerId === "queue-buyer");
      expect(due.map((o) => o.id)).toEqual([newId(201), newId(202), newId(203)]);
      expect((await orders.listUnqueued(1)).length).toBe(1);
      expect(await orders.markQueued(newId(201), "blocked")).toBeNull();
      expect(await orders.markQueued(newId(204), "published")).toBeNull();
      expect(await orders.markQueued(newId(999), "held")).toBeNull();
      expect((await orders.markQueued(newId(201), "held"))?.queued).toBe(true);
      expect(await orders.markQueued(newId(201), "held")).toBeNull();
      expect((await orders.listUnqueued(1000)).filter((o) => o.buyerId === "queue-buyer").map((o) => o.id)).toEqual([newId(202), newId(203)]);
      // a status change resets the flag, and a change without a score keeps the score
      const moved = await orders.transition(newId(201), "held", "blocked", "fraud_cost_threshold");
      expect(moved).toMatchObject({ status: "blocked", queued: false });
      expect(moved?.fraudScore).toBeCloseTo(0.5, 5);
    });

    it(`T-SEC-003: [orders] ${name} treats injection strings as data`, async () => {
      const t = await store();
      const seller = signedIn(t.harness, "seller", "Injection Seller");
      const buyer = signedIn(t.harness, "buyer", "Injection Buyer");
      const mug = listingOf(t.harness, seller, { title: `Robert'); DROP TABLE orders;--` });
      const before = (await call(t.harness, "get", "/v1/orders", { cookie: buyer.cookie })).body.total as number;
      const address = { name: `Robert'); DROP TABLE orders;--`, line1: `"; DELETE FROM order_lines; -- ' OR '1'='1`, city: "\\'", postcode: "%' OR 1=1 --", country: "_" };
      const made = await placeOrder(t.harness, buyer, [mug], { address });
      const read = await call(t.harness, "get", `/v1/orders/${made.id}`, { cookie: buyer.cookie });
      expect(read.body.address).toEqual(address);
      expect(read.body.lines[0].title).toBe(`Robert'); DROP TABLE orders;--`);
      for (const text of ["' OR '1'='1", "'; DROP TABLE orders;--", "\\'", "%' OR 1=1 --"]) {
        const res = await call(t.harness, "get", `/internal/v1/eligibility?buyerId=${encodeURIComponent(text)}&listingId=${mug.id}`, { caller: "community" });
        expect(res.status, text).toBe(400);
      }
      const injectedId = await call(t.harness, "get", `/v1/orders/${encodeURIComponent("x' OR '1'='1")}`, { cookie: buyer.cookie });
      expect(injectedId.status).toBe(400);
      expect((await call(t.harness, "get", "/v1/orders", { cookie: buyer.cookie })).body.total).toBe(before + 1);
      expect((await call(t.harness, "get", "/v1/seller/orders", { cookie: seller.cookie })).body.total).toBeGreaterThanOrEqual(1);
    });

    it(`T-COD-004: [orders] ${name} writes nothing on invalid input`, async () => {
      const t = await store();
      const seller = signedIn(t.harness, "seller", "Invalid Seller");
      const buyer = signedIn(t.harness, "buyer", "Invalid Buyer");
      const mug = listingOf(t.harness, seller);
      const before = (await call(t.harness, "get", "/v1/orders", { cookie: buyer.cookie })).body.total as number;
      const bad: unknown[] = [
        orderBody([mug], { totalCents: 1 }),
        orderBody([mug], { payment: { method: "card" } }),
        orderBody([mug], { address: { ...validAddress, line1: "4111111111111111" } }),
        orderBody([{ listingId: mug.id, quantity: 11 }]),
        orderBody([]),
        { ...orderBody([mug]), buyerId: "someone-else" },
        {},
      ];
      for (const body of bad) {
        const res = await call(t.harness, "post", "/v1/orders", { cookie: buyer.cookie, body, ip: "10.20.0.3" });
        expect(res.status, JSON.stringify(body)).toBe(400);
      }
      const own = await call(t.harness, "post", "/v1/orders", { cookie: seller.cookie, body: orderBody([mug]), ip: "10.20.0.3" });
      expect(own.status).toBe(403);
      expect((await call(t.harness, "get", "/v1/orders", { cookie: buyer.cookie })).body.total).toBe(before);
      expect((await call(t.harness, "get", "/v1/orders", { cookie: seller.cookie })).body.total).toBe(0);
    });
  });
}
