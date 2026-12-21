import { describe, expect, it } from "vitest";
import { HttpOwnerClient } from "../../src/repositories/http-owner-client.js";
import { queueStoreSuite } from "../helpers/queue-store-suite.js";
import { MemoryQueueRepository } from "../helpers/memory-queue.js";
import { buildTestApp, call, decisionPath, itemBody, signedIn, submit } from "../helpers/test-app.js";

const auditPath = "/v1/audit";

describe("decisions with fake owners (F-MOD-03, F-MOD-04)", () => {
  it("T-MOD-007: [moderation] approve asks the owner for published, reject for blocked, and the items are closed with the note", async () => {
    const t = buildTestApp();
    const moderator = signedIn(t);
    const listing = await submit(t, "catalog", itemBody(1));
    const message = await submit(t, "community", itemBody(2, { sourceType: "message" }));
    const approved = await call(t, "post", decisionPath(listing.id), { cookie: moderator.cookie, body: { decision: "approve", note: "Looks fine" } });
    expect(approved.status).toBe(200);
    expect(approved.body).toMatchObject({ status: "approved", decidedBy: moderator.userId, note: "Looks fine" });
    expect(approved.body.decidedAt).toMatch(/^\d{4}-\d\d-\d\dT/);
    const rejected = await call(t, "post", decisionPath(message.id), { cookie: moderator.cookie, body: { decision: "reject" } });
    expect(rejected.body).toMatchObject({ status: "rejected", note: null });
    expect(t.owners.calls).toEqual([
      { sourceService: "catalog", sourceType: "listing", sourceId: listing.sourceId, status: "published" },
      { sourceService: "community", sourceType: "message", sourceId: message.sourceId, status: "blocked" },
    ]);
    const open = await call(t, "get", "/v1/queue", { cookie: moderator.cookie });
    expect(open.body.total).toBe(0);
  });

  it("T-MOD-008: [moderation] an owner that is down keeps the item open, writes no audit entry and the decision can be retried", async () => {
    const t = buildTestApp();
    const moderator = signedIn(t);
    const item = await submit(t, "catalog", itemBody(1));
    t.owners.down.add("catalog");
    const failed = await call(t, "post", decisionPath(item.id), { cookie: moderator.cookie, body: { decision: "reject", note: "Spam" } });
    expect(failed.status).toBe(503);
    expect(failed.body.error.code).toBe("E_UPSTREAM");
    expect(t.store.rows[0]).toMatchObject({ status: "open", decidedAt: null, decidedBy: null, note: null });
    expect(t.store.audit).toHaveLength(0);
    t.owners.down.clear();
    const retried = await call(t, "post", decisionPath(item.id), { cookie: moderator.cookie, body: { decision: "reject", note: "Spam" } });
    expect(retried.status).toBe(200);
    expect(retried.body.status).toBe("rejected");
    expect(t.store.audit).toHaveLength(1);
  });

  it("T-MOD-008: [moderation] a database that fails after the owner confirmed keeps the item open and the answer is generic", async () => {
    const t = buildTestApp();
    const moderator = signedIn(t);
    const item = await submit(t, "community", itemBody(1, { sourceType: "review" }));
    t.store.failClose = true;
    const res = await call(t, "post", decisionPath(item.id), { cookie: moderator.cookie, body: { decision: "approve" } });
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("E_INTERNAL");
    t.store.failClose = false;
    expect(t.store.rows[0]?.status).toBe("open");
    const retried = await call(t, "post", decisionPath(item.id), { cookie: moderator.cookie, body: { decision: "approve" } });
    expect(retried.status).toBe(200);
  });

  it("T-MOD-011: [moderation] a decision writes one audit entry that names the moderator and the decision, newest first, 20 per page", async () => {
    const t = buildTestApp();
    const moderator = signedIn(t, "moderator", "Mona Moderator");
    const first = await submit(t, "catalog", itemBody(1));
    const second = await submit(t, "catalog", itemBody(2));
    await call(t, "post", decisionPath(first.id), { cookie: moderator.cookie, body: { decision: "approve", note: "Fine" } });
    t.clock.now += 5000;
    await call(t, "post", decisionPath(second.id), { cookie: moderator.cookie, body: { decision: "reject" } });
    const res = await call(t, "get", auditPath, { cookie: moderator.cookie });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, pageSize: 20, total: 2 });
    expect(res.body.items).toHaveLength(2);
    expect(res.body.items[0]).toMatchObject({ itemId: second.id, actorUserId: moderator.userId, actorName: "Mona Moderator", action: "decide", decision: "reject", note: null, outcome: "blocked" });
    expect(res.body.items[1]).toMatchObject({ itemId: first.id, decision: "approve", note: "Fine", outcome: "published" });
    expect(res.body.items[0].at).toMatch(/^\d{4}-\d\d-\d\dT/);
    expect((await call(t, "get", `${auditPath}?page=2`, { cookie: moderator.cookie })).body.items).toEqual([]);
    expect((await call(t, "get", `${auditPath}?page=0`, { cookie: moderator.cookie })).status).toBe(400);
    expect((await call(t, "get", `${auditPath}?actor=x`, { cookie: moderator.cookie })).status).toBe(400);
  });
});

describe("owners that are not gates (F-MOD-05)", () => {
  it("T-MOD-014: [moderation] an item resent after recovery is one queue item, also when two owners resend at once", async () => {
    const t = buildTestApp();
    const body = itemBody(1, { sourceType: "message" });
    const sends = await Promise.all([1, 2, 3].map(() => call(t, "post", "/internal/v1/queue", { caller: "community", body })));
    for (const res of sends) expect([200, 201]).toContain(res.status);
    expect(new Set(sends.map((r) => r.body.id)).size).toBe(1);
    t.clock.now += 60_000;
    const later = await call(t, "post", "/internal/v1/queue", { caller: "community", body });
    expect(later.status).toBe(200);
    expect(t.store.rows).toHaveLength(1);
  });

  it("T-MOD-015: [moderation] a published low-priority item keeps the owner status published and reject asks the owner for blocked", async () => {
    const t = buildTestApp();
    const moderator = signedIn(t);
    const item = await submit(t, "community", itemBody(1, { sourceType: "review", status: "published", priority: "low", reason: "rating_text_mismatch" }));
    expect(item).toMatchObject({ ownerStatus: "published", priority: "low", status: "open" });
    expect(t.store.rows[0]?.ownerStatus).toBe("published");
    const res = await call(t, "post", decisionPath(item.id), { cookie: moderator.cookie, body: { decision: "reject", note: "Misleading" } });
    expect(res.status).toBe(200);
    expect(t.owners.calls).toEqual([{ sourceService: "community", sourceType: "review", sourceId: item.sourceId, status: "blocked" }]);
  });
});

describe("what the queue shows (NF-FS-01)", () => {
  it("T-FS-001: [moderation] other users see nothing of the queue and nothing is leaked in the refusal", async () => {
    const t = buildTestApp();
    const buyer = signedIn(t, "buyer");
    const item = await submit(t, "catalog", itemBody(1, { text: "SECRET-CANARY held text" }));
    for (const path of ["/v1/queue", `/v1/queue/${item.id}`, auditPath]) {
      const res = await call(t, "get", path, { cookie: buyer.cookie });
      expect(res.status, path).toBe(403);
      expect(JSON.stringify(res.body)).not.toContain("SECRET-CANARY");
    }
    const owner = await call(t, "get", "/v1/queue", { caller: "catalog", cookie: buyer.cookie });
    expect(owner.status).toBe(403);
    const anonymous = await call(t, "get", `/v1/queue/${item.id}`);
    expect(anonymous.status).toBe(401);
  });

  it("T-FS-002: [moderation] a moderator sees every open item with its owner status and priority in words, and closed items leave the queue", async () => {
    const t = buildTestApp();
    const moderator = signedIn(t);
    const held = await submit(t, "catalog", itemBody(1));
    const blocked = await submit(t, "catalog", itemBody(2, { status: "blocked", reason: "toxicity_model" }));
    const low = await submit(t, "community", itemBody(3, { sourceType: "review", status: "published", priority: "low" }));
    const list = await call(t, "get", "/v1/queue", { cookie: moderator.cookie });
    expect(list.body.items.map((i: { id: string; ownerStatus: string; priority: string }) => [i.id, i.ownerStatus, i.priority])).toEqual([
      [held.id, "held", "normal"],
      [blocked.id, "blocked", "normal"],
      [low.id, "published", "low"],
    ]);
    await call(t, "post", decisionPath(blocked.id), { cookie: moderator.cookie, body: { decision: "approve" } });
    const after = await call(t, "get", "/v1/queue", { cookie: moderator.cookie });
    expect(after.body.items.map((i: { id: string }) => i.id)).toEqual([held.id, low.id]);
    const closed = await call(t, "get", `/v1/queue/${blocked.id}`, { cookie: moderator.cookie });
    expect(closed.body.status).toBe("approved");
  });
});

describe("owner answers are checked (NF-ZT-05)", () => {
  const link = { baseUrl: "http://owner.test", token: "t".repeat(40) };
  const item = { sourceService: "catalog" as const, sourceType: "listing" as const, sourceId: "3f2b8c1e-5a0d-4e7b-9c36-000000000001" };

  function client(answer: () => Response): HttpOwnerClient {
    return new HttpOwnerClient({ catalog: link, community: link, orders: link, fetchImpl: async () => answer() });
  }

  it("T-ZT-010: [moderation] an owner answer that fails its schema, names another item or another status leaves the item open", async () => {
    const t = buildTestApp({ owners: client(() => new Response(JSON.stringify({ id: item.sourceId, status: "published", holdReason: null, extra: 1 }), { status: 200 })) });
    const moderator = signedIn(t);
    const posted = await submit(t, "catalog", { ...itemBody(1), sourceId: item.sourceId });
    const answers: Response[] = [
      new Response("<html>ok</html>", { status: 200 }),
      new Response(JSON.stringify({ id: item.sourceId, status: "held", holdReason: "spam_model" }), { status: 200 }),
      new Response(JSON.stringify({ id: "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e", status: "published", holdReason: null }), { status: 200 }),
      new Response(JSON.stringify({ id: item.sourceId, status: "published", holdReason: null, extra: 1 }), { status: 200 }),
      new Response(JSON.stringify({ error: { code: "E_CONFLICT", message: "no", requestId: "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e" } }), { status: 409 }),
    ];
    for (const answer of answers) {
      const failing = client(() => answer.clone());
      await expect(failing.setStatus(item, "published")).rejects.toMatchObject({ code: "E_UPSTREAM" });
    }
    const res = await call(t, "post", decisionPath(posted.id), { cookie: moderator.cookie, body: { decision: "approve" } });
    expect(res.status).toBe(503);
    expect(t.store.rows[0]?.status).toBe("open");
    expect(t.store.audit).toHaveLength(0);
    const good = client(() => new Response(JSON.stringify({ id: item.sourceId, status: "blocked", holdReason: "spam_model" }), { status: 200 }));
    await expect(good.setStatus(item, "blocked")).resolves.toBeUndefined();
  });
});

describe("health and invalid input (NF-OBS-02, NF-COD-03)", () => {
  it("T-OBS-004: [moderation] health answers 503 when the database does not answer and never shows the reason", async () => {
    const t = buildTestApp();
    t.store.failPing = true;
    const res = await call(t, "get", "/health", { caller: null });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("E_UPSTREAM");
    expect(JSON.stringify(res.body)).not.toMatch(/127\.0\.0\.1|hunter2|5432/);
    t.store.failPing = false;
    expect((await call(t, "get", "/health", { caller: null })).status).toBe(200);
  });

  it("T-COD-004: [moderation] invalid input writes nothing", async () => {
    const t = buildTestApp();
    const bad: Record<string, unknown>[] = [
      { text: "" },
      { text: "t".repeat(2001) },
      { sourceId: "not-a-uuid" },
      { priority: "urgent" },
      { status: "pending" },
      { reason: "" },
      { reason: "r".repeat(61) },
      { checks: { spam: 2 } },
      { actor: "u1" },
    ];
    for (const change of bad) {
      const res = await call(t, "post", "/internal/v1/queue", { caller: "catalog", body: { ...itemBody(1), ...change } });
      expect(res.status, JSON.stringify(change).slice(0, 60)).toBe(400);
    }
    expect((await call(t, "post", "/internal/v1/queue", { caller: "catalog", rawBody: "{not json" })).status).toBe(400);
    expect((await call(t, "post", "/internal/v1/queue", { caller: "catalog" })).status).toBe(400);
    expect(t.store.rows).toHaveLength(0);
    expect(t.store.audit).toHaveLength(0);
  });
});

queueStoreSuite("memory", async () => new MemoryQueueRepository());
