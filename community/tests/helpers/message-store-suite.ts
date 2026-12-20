import { afterAll, describe, expect, it } from "vitest";
import type { MessageRepository, NewMessage } from "../../src/domain/ports.js";
import { call, listingOf, sendMessage, signedIn, threadPath, type Harness } from "./test-app.js";

export interface StoreUnderTest {
  harness: Harness;
  messages: MessageRepository;
  close: () => Promise<void>;
}

const newId = (n: number): string => `3f2b8c1e-5a0d-4e7b-9c36-${String(n).padStart(12, "0")}`;
const listingId = (n: number): string => `7c1d9e22-4b6f-4a58-8d0e-${String(n).padStart(12, "0")}`;

/**
 * One suite for the message store, run against the memory fake and against PostgreSQL (NF-COD-01).
 * Both must pass the same cases, so the fake cannot drift from the real store.
 */
export function messageStoreSuite(name: string, open: () => Promise<StoreUnderTest>): void {
  describe(`message store: ${name}`, () => {
    let opened: StoreUnderTest | undefined;
    const store = async (): Promise<StoreUnderTest> => {
      opened ??= await open();
      return opened;
    };
    afterAll(async () => {
      await opened?.close();
    });

    it(`T-COD-002: [community] ${name} stores, reads, lists and changes messages the same way`, async () => {
      const { messages } = await store();
      const base = new Date("2026-12-01T10:00:00.000Z");
      const message = (n: number, listing: number, buyerId: string, senderId: string, body = `Text ${n}`): NewMessage => ({
        id: newId(100 + n),
        listingId: listingId(listing),
        sellerId: "store-seller",
        buyerId,
        senderId,
        body,
        createdAt: new Date(base.getTime() + n * 60_000),
      });
      const first = await messages.insertPending(message(1, 1, "buyer-a", "buyer-a"));
      expect(first).toMatchObject({ id: newId(101), listingId: listingId(1), sellerId: "store-seller", buyerId: "buyer-a", senderId: "buyer-a", body: "Text 1", status: "pending", holdReason: null, queued: false });
      expect(first.createdAt.toISOString()).toBe("2026-12-01T10:01:00.000Z");
      expect(await messages.findById(newId(999))).toBeNull();
      expect(await messages.findById(newId(101))).toEqual(first);
      await expect(messages.insertPending(message(1, 1, "buyer-a", "buyer-a"))).rejects.toThrow();
      expect(await messages.hasThread(listingId(1), "buyer-a")).toBe(false); // pending is not published
      // state changes only from the expected status
      expect(await messages.transition(newId(101), "held", "published", null)).toBeNull();
      expect(await messages.transition(newId(999), "pending", "published", null)).toBeNull();
      expect(await messages.transition(newId(101), "pending", "published", null)).toMatchObject({ status: "published", holdReason: null });
      expect(await messages.hasThread(listingId(1), "buyer-a")).toBe(true);
      expect(await messages.hasThread(listingId(1), "buyer-b")).toBe(false);
      expect(await messages.hasThread(listingId(2), "buyer-a")).toBe(false);
      for (const [n, listing, buyer, sender] of [[2, 1, "buyer-a", "store-seller"], [3, 1, "buyer-a", "buyer-a"], [4, 1, "buyer-a", "buyer-a"], [5, 2, "buyer-a", "buyer-a"], [6, 1, "buyer-b", "buyer-b"]] as const) {
        await messages.insertPending(message(n, listing, buyer, sender));
      }
      expect((await messages.transition(newId(102), "pending", "published", null))?.status).toBe("published");
      expect(await messages.transition(newId(103), "pending", "held", "spam_model")).toMatchObject({ status: "held", holdReason: "spam_model", queued: false });
      expect((await messages.transition(newId(104), "pending", "blocked", "toxicity_model"))?.status).toBe("blocked");
      expect((await messages.transition(newId(105), "pending", "published", null))?.status).toBe("published");
      expect((await messages.transition(newId(106), "pending", "published", null))?.status).toBe("published");
      // a thread, oldest first: both sides see published messages and each side sees its own others
      const forSeller = await messages.listThread(listingId(1), "buyer-a", "store-seller", 1, 20);
      expect(forSeller.total).toBe(2);
      expect(forSeller.items.map((m) => m.id)).toEqual([newId(101), newId(102)]);
      const forBuyer = await messages.listThread(listingId(1), "buyer-a", "buyer-a", 1, 20);
      expect(forBuyer.items.map((m) => [m.id, m.status])).toEqual([[newId(101), "published"], [newId(102), "published"], [newId(103), "held"], [newId(104), "blocked"]]);
      expect((await messages.listThread(listingId(1), "buyer-a", "buyer-a", 2, 3)).items.map((m) => m.id)).toEqual([newId(104)]);
      expect((await messages.listThread(listingId(1), "buyer-a", "buyer-b", 1, 20)).total).toBe(0);
      expect((await messages.listThread(listingId(1), "buyer-a", "someone-else", 1, 20)).total).toBe(0);
      expect((await messages.listThread(listingId(1), "buyer-z", "buyer-z", 1, 20)).total).toBe(0);
      // the inbox: one entry per thread, newest first, the last message the viewer may see
      const inboxA = await messages.listInbox("buyer-a", 1, 20);
      expect(inboxA.total).toBe(2);
      expect(inboxA.items.map((i) => [i.listingId, i.buyerId, i.sellerId, i.lastMessage.id])).toEqual([
        [listingId(2), "buyer-a", "store-seller", newId(105)],
        [listingId(1), "buyer-a", "store-seller", newId(104)],
      ]);
      const inboxSeller = await messages.listInbox("store-seller", 1, 20);
      expect(inboxSeller.items.map((i) => [i.listingId, i.buyerId, i.lastMessage.id])).toEqual([
        [listingId(1), "buyer-b", newId(106)],
        [listingId(2), "buyer-a", newId(105)],
        [listingId(1), "buyer-a", newId(102)],
      ]);
      expect((await messages.listInbox("store-seller", 2, 2)).items.map((i) => i.lastMessage.id)).toEqual([newId(102)]);
      expect((await messages.listInbox("nobody", 1, 20)).total).toBe(0);
      // messages that moderation has not got yet, oldest first
      expect((await messages.listUnqueued(10)).map((m) => m.id)).toEqual([newId(103), newId(104)]);
      expect((await messages.listUnqueued(1)).map((m) => m.id)).toEqual([newId(103)]);
      expect(await messages.markQueued(newId(103), "blocked")).toBeNull();
      expect(await messages.markQueued(newId(101), "published")).toBeNull();
      expect(await messages.markQueued(newId(103), "held")).toMatchObject({ queued: true });
      expect(await messages.markQueued(newId(103), "held")).toBeNull();
      expect((await messages.listUnqueued(10)).map((m) => m.id)).toEqual([newId(104)]);
      // a status change puts the queued flag back
      expect(await messages.transition(newId(103), "held", "blocked", "spam_model")).toMatchObject({ status: "blocked", queued: false });
      await expect(messages.ping()).resolves.toBeUndefined();
    });

    it(`T-FS-003: [community] ${name} counts only published messages as a thread`, async () => {
      const { messages } = await store();
      const at = new Date("2026-12-02T10:00:00.000Z");
      const put = (n: number, to: "pending" | "held" | "blocked" | "published", buyer: string) => async (): Promise<void> => {
        await messages.insertPending({ id: newId(500 + n), listingId: listingId(50), sellerId: "hidden-seller", buyerId: buyer, senderId: buyer, body: `Hidden ${n}`, createdAt: new Date(at.getTime() + n) });
        if (to === "held") await messages.transition(newId(500 + n), "pending", "held", "spam_model");
        if (to === "blocked") await messages.transition(newId(500 + n), "pending", "blocked", "toxicity_model");
        if (to === "published") await messages.transition(newId(500 + n), "pending", "published", null);
      };
      await put(1, "pending", "hb-pending")();
      await put(2, "held", "hb-held")();
      await put(3, "blocked", "hb-blocked")();
      await put(4, "held", "hb-mixed")();
      await put(5, "published", "hb-mixed")();
      await put(6, "published", "hb-open")();
      for (const buyer of ["hb-pending", "hb-held", "hb-blocked", "hb-none"]) expect(await messages.hasThread(listingId(50), buyer), buyer).toBe(false);
      for (const buyer of ["hb-mixed", "hb-open"]) expect(await messages.hasThread(listingId(50), buyer), buyer).toBe(true);
      // the sender still reads the own held message
      expect((await messages.listThread(listingId(50), "hb-held", "hb-held", 1, 20)).total).toBe(1);
    });

    it(`T-ZT-011: [community] ${name} lists only pending messages older than the cutoff, oldest first`, async () => {
      const { messages } = await store();
      const base = new Date("2026-12-03T10:00:00.000Z").getTime();
      const put = async (n: number, offset: number, to?: "held" | "published"): Promise<void> => {
        await messages.insertPending({ id: newId(600 + n), listingId: listingId(60), sellerId: "sp-seller", buyerId: `sp-buyer-${n}`, senderId: `sp-buyer-${n}`, body: `Stale ${n}`, createdAt: new Date(base + offset) });
        if (to === "held") await messages.transition(newId(600 + n), "pending", "held", "spam_model");
        if (to === "published") await messages.transition(newId(600 + n), "pending", "published", null);
      };
      await put(2, 2000);
      await put(1, 1000);
      await put(3, 3000, "held");
      await put(4, 4000, "published");
      await put(5, 90_000);
      const cutoff = new Date(base + 60_000);
      // the store is shared with other cases, so only the rows of this case are compared
      const mine = (rows: { id: string; listingId: string }[]): string[] => rows.filter((r) => r.listingId === listingId(60)).map((r) => r.id);
      expect(mine(await messages.listStalePending(cutoff, 1000))).toEqual([newId(601), newId(602)]);
      expect((await messages.listStalePending(cutoff, 1)).length).toBe(1);
    });

    it(`T-SEC-003: [community] ${name} treats injection strings as data`, async () => {
      const t = await store();
      const seller = signedIn(t.harness, "seller", "Injection Seller");
      const buyer = signedIn(t.harness, "buyer", "Injection Buyer");
      const mug = listingOf(t.harness, seller);
      const text = `Robert'); DROP TABLE messages;--" OR '1'='1 \\' %' OR 1=1 --`;
      const sent = await sendMessage(t.harness, buyer, mug, text);
      const read = await call(t.harness, "get", threadPath(mug.id, buyer.userId), { cookie: buyer.cookie });
      expect(read.body.items.map((m: { id: string; body: string }) => [m.id, m.body])).toEqual([[sent.id, text]]);
      const injected = await call(t.harness, "get", threadPath(mug.id, "x' OR '1'='1"), { cookie: buyer.cookie });
      expect([400, 404]).toContain(injected.status);
      expect((await call(t.harness, "get", "/v1/inbox", { cookie: buyer.cookie })).body.total).toBe(1);
    });

    it(`T-COD-004: [community] ${name} writes nothing on invalid input`, async () => {
      const t = await store();
      const seller = signedIn(t.harness, "seller", "Invalid Seller");
      const buyer = signedIn(t.harness, "buyer", "Invalid Buyer");
      const mug = listingOf(t.harness, seller);
      const bad: unknown[] = [
        { listingId: mug.id, body: "m".repeat(1001) },
        { listingId: mug.id, body: "" },
        { listingId: mug.id, body: "Hello", senderId: "someone-else" },
        { listingId: mug.id, body: "Hello", buyerId: "someone-else" },
        { listingId: "nope", body: "Hello" },
        { body: "Hello" },
        {},
      ];
      for (const body of bad) {
        const res = await call(t.harness, "post", "/v1/messages", { cookie: buyer.cookie, body, ip: "10.20.0.3" });
        expect([400, 403], JSON.stringify(body).slice(0, 60)).toContain(res.status);
      }
      const own = await call(t.harness, "post", "/v1/messages", { cookie: seller.cookie, body: { listingId: mug.id, body: "Hello" }, ip: "10.20.0.3" });
      expect(own.status).toBe(403);
      expect((await call(t.harness, "get", "/v1/inbox", { cookie: buyer.cookie })).body.total).toBe(0);
      expect((await call(t.harness, "get", "/v1/inbox", { cookie: seller.cookie })).body.total).toBe(0);
    });
  });
}
