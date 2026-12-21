import { describe, expect, it } from "vitest";
import type { Scorer } from "../../src/domain/ports.js";
import { buildTestApp, call, listingOf, replyAs, sendMessage, signedIn, threadPath, type MessageView } from "../helpers/test-app.js";

const textOf = (items: MessageView[]): string[] => items.map((m) => m.body);

/** A scorer that holds a message with the word HOLD and blocks one with the word BLOCK. */
const byKeyword: Scorer = {
  score: async (input) => {
    if (input.text.includes("BLOCK")) return { status: "blocked", holdReason: "toxicity_model" };
    if (input.text.includes("HOLD")) return { status: "held", holdReason: "spam_model" };
    return { status: "published", holdReason: null };
  },
};

describe("send a message (F-COM-01)", () => {
  it("T-COM-001: [community] a buyer sends a message about a published listing and gets it back with a status", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller", "Sana Seller");
    const buyer = signedIn(t, "buyer", "Bea Buyer");
    const mug = listingOf(t, seller);
    const res = await call(t, "post", "/v1/messages", { cookie: buyer.cookie, body: { listingId: mug.id, body: "Is the mug still available?" } });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ listingId: mug.id, buyerId: buyer.userId, senderId: buyer.userId, body: "Is the mug still available?", status: "published" });
    expect(res.body.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(new Date(res.body.createdAt).toISOString()).toBe(res.body.createdAt);
    expect(res.body).not.toHaveProperty("holdReason");
    expect(t.store.rows).toHaveLength(1);
    expect(t.store.rows[0]).toMatchObject({ listingId: mug.id, sellerId: seller.userId, buyerId: buyer.userId, senderId: buyer.userId, status: "published", queued: false });
    expect(t.scorerCalls).toEqual([{ context: "message", text: "Is the mug still available?" }]);
  });

  it("T-COM-001: [community] the seller replies in an existing thread and the reply is scored the same way", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    await sendMessage(t, buyer, mug);
    const reply = await replyAs(t, seller, buyer, mug, "Yes, it is.");
    expect(reply).toMatchObject({ senderId: seller.userId, buyerId: buyer.userId, status: "published" });
    expect(t.store.rows[1]).toMatchObject({ sellerId: seller.userId, senderId: seller.userId, buyerId: buyer.userId });
    expect(t.scorerCalls).toHaveLength(2);
  });

  it("T-COM-002: [community] a seller cannot start a thread on a listing, and nobody can write as another buyer", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const other = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    const first = await call(t, "post", "/v1/messages", { cookie: seller.cookie, body: { listingId: mug.id, body: "Hello myself" } });
    expect(first.status).toBe(403);
    expect(first.body.error.code).toBe("E_FORBIDDEN");
    const toStranger = await call(t, "post", "/v1/messages", { cookie: seller.cookie, body: { listingId: mug.id, buyerId: buyer.userId, body: "Hello buyer" } });
    expect(toStranger.status).toBe(403);
    const asOther = await call(t, "post", "/v1/messages", { cookie: buyer.cookie, body: { listingId: mug.id, buyerId: other.userId, body: "As someone else" } });
    expect(asOther.status).toBe(403);
    expect(asOther.body.error.code).toBe("E_FORBIDDEN");
    // another seller of another listing has no thread here either
    const rival = signedIn(t, "seller");
    const viaRival = await call(t, "post", "/v1/messages", { cookie: rival.cookie, body: { listingId: mug.id, buyerId: buyer.userId, body: "Not mine" } });
    expect(viaRival.status).toBe(403);
    expect(t.store.rows).toHaveLength(0);
    expect(t.scorerCalls).toHaveLength(0);
  });

  it("T-COM-003: [community] the eleventh message of one user in 60 seconds is E_RATE_LIMIT and the window then resets", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    const send = () => call(t, "post", "/v1/messages", { cookie: buyer.cookie, body: { listingId: mug.id, body: "Hello" }, ip: "10.3.0.1" });
    for (let i = 0; i < 10; i += 1) expect((await send()).status, `message ${i + 1}`).toBe(201);
    const eleventh = await send();
    expect(eleventh.status).toBe(429);
    expect(eleventh.body.error.code).toBe("E_RATE_LIMIT");
    expect(Number(eleventh.headers["retry-after"])).toBeGreaterThan(0);
    expect(t.store.rows).toHaveLength(10);
    // another user is not limited
    const second = signedIn(t, "buyer");
    expect((await call(t, "post", "/v1/messages", { cookie: second.cookie, body: { listingId: mug.id, body: "Hi" }, ip: "10.3.0.2" })).status).toBe(201);
    t.clock.now += 60_000;
    expect((await send()).status).toBe(201);
  });

  it("T-COM-003: [community] the 21st message from one client IP in 60 seconds is E_RATE_LIMIT", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const mug = listingOf(t, seller);
    const buyers = [signedIn(t, "buyer"), signedIn(t, "buyer"), signedIn(t, "buyer")];
    for (let i = 0; i < 20; i += 1) {
      const buyer = buyers[i % 3]!;
      const res = await call(t, "post", "/v1/messages", { cookie: buyer.cookie, body: { listingId: mug.id, body: "Hello" }, ip: "10.3.1.1" });
      expect(res.status, `message ${i + 1}`).toBe(201);
    }
    const over = await call(t, "post", "/v1/messages", { cookie: buyers[0]!.cookie, body: { listingId: mug.id, body: "Hello" }, ip: "10.3.1.1" });
    expect(over.status).toBe(429);
    expect(over.body.error.code).toBe("E_RATE_LIMIT");
    const elsewhere = await call(t, "post", "/v1/messages", { cookie: buyers[1]!.cookie, body: { listingId: mug.id, body: "Hello" }, ip: "10.3.1.2" });
    expect(elsewhere.status).toBe(201);
  });

  it("T-COM-004: [community] an unknown, unpublished or archived listing is E_NOT_FOUND and nothing is saved", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const unknown = await call(t, "post", "/v1/messages", { cookie: buyer.cookie, body: { listingId: "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e", body: "Hello" } });
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe("E_NOT_FOUND");
    for (const status of ["pending", "held", "blocked"] as const) {
      const hidden = listingOf(t, seller, { status });
      const res = await call(t, "post", "/v1/messages", { cookie: buyer.cookie, body: { listingId: hidden.id, body: "Hello" } });
      expect(res.status, status).toBe(404);
    }
    expect(t.store.rows).toHaveLength(0);
    expect(t.scorerCalls).toHaveLength(0);
  });

  it("T-COM-005: [community] a body of 1001 characters or none is E_VALIDATION and 1000 is accepted", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    for (const body of ["a".repeat(1001), "", 5, null]) {
      const res = await call(t, "post", "/v1/messages", { cookie: buyer.cookie, body: { listingId: mug.id, body } });
      expect(res.status, String(body).slice(0, 10)).toBe(400);
      expect(res.body.error.code).toBe("E_VALIDATION");
    }
    expect((await call(t, "post", "/v1/messages", { cookie: buyer.cookie, body: { listingId: mug.id } })).status).toBe(400);
    expect((await call(t, "post", "/v1/messages", { cookie: buyer.cookie, body: { listingId: "not-a-uuid", body: "Hello" } })).status).toBe(400);
    expect(t.store.rows).toHaveLength(0);
    expect((await call(t, "post", "/v1/messages", { cookie: buyer.cookie, body: { listingId: mug.id, body: "a".repeat(1000) } })).status).toBe(201);
  });
});

describe("a hidden message opens no thread to the seller (NF-FS-01)", () => {
  const sellerReply = (t: ReturnType<typeof buildTestApp>, seller: { cookie: string }, buyerId: string, listingId: string) => {
    t.clock.now += 60_000;
    return call(t, "post", "/v1/messages", { cookie: seller.cookie, body: { listingId, buyerId, body: "Reply" }, ip: "10.1.0.2" });
  };

  for (const [word, status] of [["HOLD", "held"], ["BLOCK", "blocked"]] as const) {
    it(`T-FS-003: [community] a thread whose only message is ${status} is refused to the seller like a thread that does not exist`, async () => {
      const t = buildTestApp({ scorer: byKeyword });
      const seller = signedIn(t, "seller");
      const buyer = signedIn(t, "buyer");
      const mug = listingOf(t, seller);
      expect((await sendMessage(t, buyer, mug, `${word} me`)).status).toBe(status);
      const res = await sellerReply(t, seller, buyer.userId, mug.id);
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("E_FORBIDDEN");
      expect(t.store.rows).toHaveLength(1);
    });
  }

  it("T-FS-003: [community] a thread with one published message still lets the seller reply", async () => {
    const t = buildTestApp({ scorer: byKeyword });
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    await sendMessage(t, buyer, mug, "HOLD me");
    await sendMessage(t, buyer, mug, "Fine");
    const res = await sellerReply(t, seller, buyer.userId, mug.id);
    expect(res.status).toBe(201);
  });

  it("T-FS-003: [community] the refusal for hidden messages has the same status and body as for no thread", async () => {
    const t = buildTestApp({ scorer: byKeyword });
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const other = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    await sendMessage(t, buyer, mug, "BLOCK me");
    const hidden = await sellerReply(t, seller, buyer.userId, mug.id);
    const none = await sellerReply(t, seller, other.userId, mug.id);
    expect(none.status).toBe(403);
    expect(hidden.status).toBe(none.status);
    // only the request id differs, it is new on every request
    const withoutId = (body: { error: Record<string, unknown> }) => ({ ...body, error: { ...body.error, requestId: undefined } });
    expect(hidden.body.error.requestId).not.toBe(none.body.error.requestId);
    expect(withoutId(hidden.body)).toEqual(withoutId(none.body));
  });
});

describe("inbox and threads (F-COM-02, NF-FS-01)", () => {
  it("T-COM-006: [community] the recipient reads published messages only, in order", async () => {
    const t = buildTestApp({ scorer: byKeyword });
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    await sendMessage(t, buyer, mug, "First question");
    await sendMessage(t, buyer, mug, "HOLD this one");
    await sendMessage(t, buyer, mug, "Second question");
    const read = await call(t, "get", threadPath(mug.id, buyer.userId), { cookie: seller.cookie });
    expect(read.status).toBe(200);
    expect(textOf(read.body.items)).toEqual(["First question", "Second question"]);
    expect(read.body).toMatchObject({ page: 1, total: 2 });
    const inbox = await call(t, "get", "/v1/inbox", { cookie: seller.cookie });
    expect(inbox.status).toBe(200);
    expect(inbox.body.total).toBe(1);
    expect(inbox.body.items[0]).toMatchObject({ listingId: mug.id, buyerId: buyer.userId, sellerId: seller.userId });
    expect(inbox.body.items[0].lastMessage.body).toBe("Second question");
  });

  it("T-COM-006: [community] the inbox lists own threads newest first and a reply is read by the buyer", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    const lamp = listingOf(t, seller, { title: "Table Lamp" });
    await sendMessage(t, buyer, mug, "About the mug");
    await sendMessage(t, buyer, lamp, "About the lamp");
    await replyAs(t, seller, buyer, mug, "The mug is yours");
    const inbox = await call(t, "get", "/v1/inbox", { cookie: buyer.cookie });
    expect(inbox.body.items.map((i: { listingId: string }) => i.listingId)).toEqual([mug.id, lamp.id]);
    expect(inbox.body.items[0].lastMessage.body).toBe("The mug is yours");
    const thread = await call(t, "get", threadPath(mug.id, buyer.userId), { cookie: buyer.cookie });
    expect(textOf(thread.body.items)).toEqual(["About the mug", "The mug is yours"]);
    const empty = await call(t, "get", "/v1/inbox", { cookie: signedIn(t, "buyer").cookie });
    expect(empty.body).toEqual({ items: [], page: 1, pageSize: 20, total: 0 });
  });

  it("T-COM-007: [community] the sender sees an own held message with status held and the recipient does not", async () => {
    const t = buildTestApp({ scorer: byKeyword });
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    const held = await sendMessage(t, buyer, mug, "HOLD me");
    expect(held.status).toBe("held");
    const own = await call(t, "get", threadPath(mug.id, buyer.userId), { cookie: buyer.cookie });
    expect(own.status).toBe(200);
    expect(own.body.items).toHaveLength(1);
    expect(own.body.items[0]).toMatchObject({ id: held.id, body: "HOLD me", status: "held" });
    expect(JSON.stringify(own.body)).not.toContain("spam_model");
    const theirs = await call(t, "get", threadPath(mug.id, buyer.userId), { cookie: seller.cookie });
    expect(theirs.status).toBe(404);
  });

  it("T-COM-008: [community] a user who is not in the thread gets E_NOT_FOUND, even for a thread that exists", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const stranger = signedIn(t, "buyer");
    const rival = signedIn(t, "seller");
    const mug = listingOf(t, seller);
    await sendMessage(t, buyer, mug);
    for (const who of [stranger, rival]) {
      const res = await call(t, "get", threadPath(mug.id, buyer.userId), { cookie: who.cookie });
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe("E_NOT_FOUND");
    }
    const missing = await call(t, "get", threadPath("3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e", buyer.userId), { cookie: buyer.cookie });
    expect(missing.status).toBe(404);
    expect((await call(t, "get", "/v1/inbox", { cookie: stranger.cookie })).body.total).toBe(0);
  });

  it("T-FS-001: [community] held and blocked messages are not shown to the other side in the thread or the inbox", async () => {
    const t = buildTestApp({ scorer: byKeyword });
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    await sendMessage(t, buyer, mug, "HOLD me");
    await sendMessage(t, buyer, mug, "BLOCK me");
    expect((await call(t, "get", "/v1/inbox", { cookie: seller.cookie })).body.items).toEqual([]);
    expect((await call(t, "get", threadPath(mug.id, buyer.userId), { cookie: seller.cookie })).status).toBe(404);
    const stranger = signedIn(t, "buyer");
    expect((await call(t, "get", threadPath(mug.id, buyer.userId), { cookie: stranger.cookie })).status).toBe(404);
  });

  it("T-FS-002: [community] the sender sees own messages in every status with the status as a word", async () => {
    const t = buildTestApp({ scorer: byKeyword });
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    await sendMessage(t, buyer, mug, "Fine");
    await sendMessage(t, buyer, mug, "HOLD me");
    await sendMessage(t, buyer, mug, "BLOCK me");
    const res = await call(t, "get", threadPath(mug.id, buyer.userId), { cookie: buyer.cookie });
    expect(res.body.items.map((m: MessageView) => [m.body, m.status])).toEqual([["Fine", "published"], ["HOLD me", "held"], ["BLOCK me", "blocked"]]);
    const inbox = await call(t, "get", "/v1/inbox", { cookie: buyer.cookie });
    expect(inbox.body.items[0].lastMessage).toMatchObject({ body: "BLOCK me", status: "blocked" });
  });
});

describe("internal status endpoint (F-COM-10)", () => {
  it("T-COM-032: [community] moderation publishes a held message and the recipient then sees it, and a repeat is success", async () => {
    const t = buildTestApp({ scorer: byKeyword });
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    const held = await sendMessage(t, buyer, mug, "HOLD me");
    expect((await call(t, "get", threadPath(mug.id, buyer.userId), { cookie: seller.cookie })).status).toBe(404);
    const ok = await call(t, "patch", `/internal/v1/messages/${held.id}/status`, { caller: "moderation", body: { status: "published" } });
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ id: held.id, status: "published", holdReason: null });
    expect(textOf((await call(t, "get", threadPath(mug.id, buyer.userId), { cookie: seller.cookie })).body.items)).toEqual(["HOLD me"]);
    const before = JSON.stringify(t.store.rows);
    const repeat = await call(t, "patch", `/internal/v1/messages/${held.id}/status`, { caller: "moderation", body: { status: "published" } });
    expect(repeat.status).toBe(200);
    expect(JSON.stringify(t.store.rows)).toBe(before);
    const blocked = await call(t, "patch", `/internal/v1/messages/${held.id}/status`, { caller: "moderation", body: { status: "blocked" } });
    expect(blocked.body).toMatchObject({ status: "blocked" });
    expect((await call(t, "get", threadPath(mug.id, buyer.userId), { cookie: seller.cookie })).status).toBe(404);
  });

  it("T-COM-032: [community] an unknown message is E_NOT_FOUND and a pending message cannot be moved", async () => {
    const t = buildTestApp();
    const missing = await call(t, "patch", "/internal/v1/messages/3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e/status", { caller: "moderation", body: { status: "published" } });
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("E_NOT_FOUND");
    const pending = await t.store.insertPending({ id: "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5f", listingId: "7c1d9e22-4b6f-4a58-8d0e-1f2a3b4c5d6e", sellerId: "s", buyerId: "b", senderId: "b", body: "x", createdAt: new Date() });
    const conflict = await call(t, "patch", `/internal/v1/messages/${pending.id}/status`, { caller: "moderation", body: { status: "published" } });
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe("E_CONFLICT");
    expect((await call(t, "patch", "/internal/v1/messages/not-a-uuid/status", { caller: "moderation", body: { status: "published" } })).status).toBe(400);
  });

  it("T-COM-033: [community] a token other than the moderation token is E_FORBIDDEN on both status endpoints and nothing changes", async () => {
    const t = buildTestApp({ scorer: byKeyword });
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const held = await sendMessage(t, buyer, listingOf(t, seller), "HOLD me");
    const reviewId = "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e";
    for (const path of [`/internal/v1/messages/${held.id}/status`, `/internal/v1/reviews/${reviewId}/status`]) {
      const web = await call(t, "patch", path, { caller: "web", body: { status: "published" } });
      expect(web.status, path).toBe(403);
      expect(web.body.error.code).toBe("E_FORBIDDEN");
      const none = await call(t, "patch", path, { caller: null, body: { status: "published" } });
      expect(none.status, path).toBe(401);
      expect(none.body.error.code).toBe("E_SERVICE_AUTH");
    }
    expect(t.store.rows[0]).toMatchObject({ status: "held" });
  });

  it("T-COM-040: [community] a message that moderation rejects is not sent to moderation again by the resend", async () => {
    const t = buildTestApp({ scorer: byKeyword });
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const held = await sendMessage(t, buyer, listingOf(t, seller), "HOLD me");
    expect(t.moderation.items).toHaveLength(1);
    const rejected = await call(t, "patch", `/internal/v1/messages/${held.id}/status`, { caller: "moderation", body: { status: "blocked" } });
    expect(rejected.status).toBe(200);
    const callsBefore = t.moderation.calls;
    await t.service.resendDue();
    expect(t.moderation.calls).toBe(callsBefore);
  });
});
