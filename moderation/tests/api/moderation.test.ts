import { describe, expect, it } from "vitest";
import { buildTestApp, call, decisionPath, itemBody, signedIn, submit } from "../helpers/test-app.js";

const unknownId = "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e";

describe("receive queue items (F-MOD-01)", () => {
  it("T-MOD-001: [moderation] the catalog token stores a flagged listing item as open and gets 201", async () => {
    const t = buildTestApp();
    const res = await call(t, "post", "/internal/v1/queue", { caller: "catalog", body: { ...itemBody(1), checks: { spam: 0.93 } } });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      sourceService: "catalog",
      sourceType: "listing",
      sourceId: itemBody(1).sourceId,
      ownerStatus: "held",
      priority: "normal",
      status: "open",
      text: "Held text 1",
      checks: { spam: 0.93 },
      reason: "spam_model",
      decidedAt: null,
      decidedBy: null,
      note: null,
    });
    expect(res.body.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(t.store.rows).toHaveLength(1);
    expect(t.store.rows[0]?.textCopy).toBe("Held text 1");
  });

  it("T-MOD-002: [moderation] the same owner, type and source id again returns 200 with the same item and one row", async () => {
    const t = buildTestApp();
    const first = await call(t, "post", "/internal/v1/queue", { caller: "community", body: itemBody(2, { sourceType: "message" }) });
    expect(first.status).toBe(201);
    const before = JSON.stringify(t.store.rows);
    const again = await call(t, "post", "/internal/v1/queue", { caller: "community", body: itemBody(2, { sourceType: "message", text: "Changed text", priority: "low", reason: "toxicity_model" }) });
    expect(again.status).toBe(200);
    expect(again.body).toEqual(first.body);
    expect(t.store.rows).toHaveLength(1);
    expect(JSON.stringify(t.store.rows)).toBe(before);
    const otherType = await call(t, "post", "/internal/v1/queue", { caller: "community", body: itemBody(2, { sourceType: "review" }) });
    expect(otherType.status).toBe(201);
    expect(t.store.rows).toHaveLength(2);
  });

  it("T-MOD-003: [moderation] a token cannot claim another source service or a type that its service does not own", async () => {
    const t = buildTestApp();
    const cases: { caller: "catalog" | "community" | "orders"; body: unknown }[] = [
      { caller: "catalog", body: itemBody(3, { sourceService: "community" }) },
      { caller: "catalog", body: itemBody(3, { sourceType: "message" }) },
      { caller: "community", body: itemBody(3, { sourceType: "listing" }) },
      { caller: "community", body: itemBody(3, { sourceType: "order" }) },
      { caller: "orders", body: itemBody(3, { sourceType: "review" }) },
      { caller: "orders", body: itemBody(3, { sourceService: "catalog", sourceType: "order" }) },
    ];
    for (const row of cases) {
      const res = await call(t, "post", "/internal/v1/queue", { caller: row.caller, body: row.body });
      expect(res.status, JSON.stringify(row)).toBe(403);
      expect(res.body.error.code).toBe("E_FORBIDDEN");
    }
    expect(t.store.rows).toHaveLength(0);
    const own = await call(t, "post", "/internal/v1/queue", { caller: "orders", body: itemBody(3, { sourceService: "orders", sourceType: "order" }) });
    expect(own.status).toBe(201);
    expect(own.body.sourceService).toBe("orders");
  });
});

describe("moderator queue (F-MOD-02)", () => {
  it("T-MOD-004: [moderation] the queue lists open items, normal first, then low, oldest first, 20 per page", async () => {
    const t = buildTestApp();
    const moderator = signedIn(t);
    const oldLow = await submit(t, "catalog", itemBody(1, { priority: "low" }));
    const normal = await submit(t, "catalog", itemBody(2));
    const newerNormal = await submit(t, "community", itemBody(3, { sourceType: "message" }));
    const res = await call(t, "get", "/v1/queue", { cookie: moderator.cookie });
    expect(res.status).toBe(200);
    expect(res.body.items.map((i: { id: string }) => i.id)).toEqual([normal.id, newerNormal.id, oldLow.id]);
    expect(res.body).toMatchObject({ page: 1, pageSize: 20, total: 3 });
    for (let n = 10; n < 32; n += 1) await submit(t, "catalog", itemBody(n));
    const first = await call(t, "get", "/v1/queue", { cookie: moderator.cookie });
    const second = await call(t, "get", "/v1/queue?page=2", { cookie: moderator.cookie });
    expect(first.body.items).toHaveLength(20);
    expect(second.body.items).toHaveLength(5);
    expect(second.body.items.at(-1).id).toBe(oldLow.id);
    const one = await call(t, "get", `/v1/queue/${normal.id}`, { cookie: moderator.cookie });
    expect(one.status).toBe(200);
    expect(one.body).toMatchObject({ id: normal.id, text: "Held text 2", reason: "spam_model", status: "open" });
    const missing = await call(t, "get", `/v1/queue/${unknownId}`, { cookie: moderator.cookie });
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("E_NOT_FOUND");
  });

  it("T-MOD-005: [moderation] a buyer or a seller gets E_FORBIDDEN on the queue, an item, a decision and the audit log", async () => {
    const t = buildTestApp();
    const item = await submit(t, "catalog", itemBody(1));
    for (const role of ["buyer", "seller"] as const) {
      const user = signedIn(t, role);
      const paths: [("get" | "post"), string, unknown?][] = [
        ["get", "/v1/queue"],
        ["get", `/v1/queue/${item.id}`],
        ["post", decisionPath(item.id), { decision: "approve" }],
        ["get", "/v1/audit"],
      ];
      for (const [method, path, body] of paths) {
        const res = await call(t, method, path, { cookie: user.cookie, body });
        expect(res.status, `${role} ${path}`).toBe(403);
        expect(res.body.error.code).toBe("E_FORBIDDEN");
      }
    }
    expect(t.owners.calls).toHaveLength(0);
    expect(t.store.rows[0]?.status).toBe("open");
  });

  it("T-MOD-006: [moderation] no session is E_UNAUTHENTICATED and an identity outage is E_UPSTREAM", async () => {
    const t = buildTestApp();
    const moderator = signedIn(t);
    const none = await call(t, "get", "/v1/queue");
    expect(none.status).toBe(401);
    expect(none.body.error.code).toBe("E_UNAUTHENTICATED");
    const unknown = await call(t, "get", "/v1/queue", { cookie: "session=nobody" });
    expect(unknown.status).toBe(401);
    t.identity.down = true;
    for (const path of ["/v1/queue", "/v1/audit"]) {
      const res = await call(t, "get", path, { cookie: moderator.cookie });
      expect(res.status, path).toBe(503);
      expect(res.body.error.code).toBe("E_UPSTREAM");
    }
  });
});

describe("decide an item (F-MOD-03)", () => {
  it("T-MOD-009: [moderation] a closed item cannot be decided again", async () => {
    const t = buildTestApp();
    const moderator = signedIn(t);
    const item = await submit(t, "catalog", itemBody(1));
    const approved = await call(t, "post", decisionPath(item.id), { cookie: moderator.cookie, body: { decision: "approve" } });
    expect(approved.status).toBe(200);
    const calls = t.owners.calls.length;
    const before = JSON.stringify(t.store.rows) + JSON.stringify(t.store.audit);
    for (const decision of ["reject", "approve"]) {
      const res = await call(t, "post", decisionPath(item.id), { cookie: moderator.cookie, body: { decision } });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe("E_CONFLICT");
    }
    expect(t.owners.calls).toHaveLength(calls);
    expect(JSON.stringify(t.store.rows) + JSON.stringify(t.store.audit)).toBe(before);
    const missing = await call(t, "post", decisionPath(unknownId), { cookie: moderator.cookie, body: { decision: "approve" } });
    expect(missing.status).toBe(404);
  });

  it("D-107: [moderation] when another moderator closes the item during our call, the owner is set back to the winner's status", async () => {
    const statuses: string[] = [];
    let rival: (() => void) | undefined;
    const owners = {
      async setStatus(_item: unknown, status: string): Promise<void> {
        statuses.push(status);
        rival?.();
        rival = undefined;
      },
    };
    const t = buildTestApp({ owners });
    const moderator = signedIn(t);
    const item = await submit(t, "catalog", itemBody(1));
    rival = () => {
      const row = t.store.rows[0];
      if (row !== undefined) Object.assign(row, { status: "rejected", decidedBy: "other", decidedAt: new Date() });
    };
    const res = await call(t, "post", decisionPath(item.id), { cookie: moderator.cookie, body: { decision: "approve" } });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("E_CONFLICT");
    expect(statuses).toEqual(["published", "blocked"]);
    expect(t.store.audit).toHaveLength(0);
  });

  it("T-MOD-010: [moderation] a note of 501 characters is E_VALIDATION, 500 is accepted, and nothing changes on a bad body", async () => {
    const t = buildTestApp();
    const moderator = signedIn(t);
    const item = await submit(t, "catalog", itemBody(1));
    const bad: unknown[] = [{ decision: "approve", note: "n".repeat(501) }, { decision: "maybe" }, { note: "x" }, {}, { decision: "approve", note: 5 }, { decision: "approve", extra: 1 }];
    for (const body of bad) {
      const res = await call(t, "post", decisionPath(item.id), { cookie: moderator.cookie, body });
      expect(res.status, JSON.stringify(body).slice(0, 60)).toBe(400);
      expect(res.body.error.code).toBe("E_VALIDATION");
    }
    expect((await call(t, "post", decisionPath("not-a-uuid"), { cookie: moderator.cookie, body: { decision: "approve" } })).status).toBe(400);
    expect((await call(t, "post", decisionPath(item.id), { cookie: moderator.cookie, rawBody: "{not json" })).status).toBe(400);
    expect(t.owners.calls).toHaveLength(0);
    expect(t.store.rows[0]?.status).toBe("open");
    expect(t.store.audit).toHaveLength(0);
    const ok = await call(t, "post", decisionPath(item.id), { cookie: moderator.cookie, body: { decision: "approve", note: "n".repeat(500) } });
    expect(ok.status).toBe(200);
    expect(ok.body.note).toHaveLength(500);
  });
});

describe("audit log (F-MOD-04)", () => {
  it("T-MOD-013: [moderation] a body with an actor field is E_VALIDATION and the audit actor is the session user", async () => {
    const t = buildTestApp();
    const moderator = signedIn(t, "moderator", "Mona Moderator");
    const item = await submit(t, "catalog", itemBody(1));
    for (const extra of [{ actor: "mallory" }, { actorId: "user99" }, { actorName: "Boss" }, { decidedBy: "user99" }]) {
      const res = await call(t, "post", decisionPath(item.id), { cookie: moderator.cookie, body: { decision: "approve", ...extra } });
      expect(res.status, JSON.stringify(extra)).toBe(400);
      expect(res.body.error.code).toBe("E_VALIDATION");
    }
    expect(t.store.audit).toHaveLength(0);
    const ok = await call(t, "post", decisionPath(item.id), { cookie: moderator.cookie, body: { decision: "reject", note: "Spam" } });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ status: "rejected", decidedBy: moderator.userId, note: "Spam" });
    expect(t.store.audit).toHaveLength(1);
    expect(t.store.audit[0]).toMatchObject({ actorUserId: moderator.userId, actorName: "Mona Moderator", decision: "reject", itemId: item.id });
  });
});
