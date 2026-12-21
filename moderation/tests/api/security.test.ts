import { describe, expect, it } from "vitest";
import type { QueueRepository } from "../../src/domain/ports.js";
import { buildTestApp, call, decisionPath, itemBody, signedIn, submit } from "../helpers/test-app.js";

const id = "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e";

describe("input, limits and errors (NF-SEC-01 to NF-SEC-05, NF-SEC-11, NF-SEC-15, NF-SEC-17)", () => {
  it("T-SEC-001: [moderation] an unknown field is E_VALIDATION on every body and query", async () => {
    const t = buildTestApp();
    const moderator = signedIn(t);
    const item = await submit(t, "catalog", itemBody(1));
    const bodies: unknown[] = [{ decision: "approve", admin: true }, { decision: "approve", note: "ok", status: "published" }];
    for (const body of bodies) {
      const res = await call(t, "post", decisionPath(item.id), { cookie: moderator.cookie, body });
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.body.error.code).toBe("E_VALIDATION");
    }
    const queued = await call(t, "post", "/internal/v1/queue", { caller: "catalog", body: { ...itemBody(2), admin: true } });
    expect(queued.status).toBe(400);
    for (const path of ["/v1/queue?unknown=1", "/v1/queue?page=1&sort=newest", `/v1/queue/${item.id}?q=a`, "/v1/audit?actor=x"]) {
      const res = await call(t, "get", path, { cookie: moderator.cookie });
      expect(res.status, path).toBe(400);
    }
    const notJson = await call(t, "post", decisionPath(item.id), { cookie: moderator.cookie, rawBody: "{not json" });
    expect(notJson.status).toBe(400);
    expect(notJson.body.error.code).toBe("E_VALIDATION");
    expect((await call(t, "post", decisionPath(item.id), { cookie: moderator.cookie })).status).toBe(400);
    expect(t.store.rows).toHaveLength(1);
    expect(t.store.rows[0]?.status).toBe("open");
  });

  it("T-SEC-002: [moderation] a malformed answer from identity or an owner is reported as unavailable, never trusted", async () => {
    const { HttpIdentityClient } = await import("../../src/repositories/http-identity-client.js");
    const bad: unknown[] = ["<html>oops</html>", { userId: "u1" }, { userId: "u1", role: "admin", displayName: "x", createdAt: "2026-01-01T00:00:00.000Z" }, []];
    for (const body of bad) {
      const client = new HttpIdentityClient({ baseUrl: "http://identity.test", token: "t".repeat(40), fetchImpl: async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status: 200 }) });
      await expect(client.resolveSession("session=x"), JSON.stringify(body)).rejects.toMatchObject({ code: "E_UPSTREAM" });
    }
  });

  it("T-SEC-003: [moderation] injection strings are stored and read back as data", async () => {
    const t = buildTestApp();
    const moderator = signedIn(t);
    const text = `Robert'); DROP TABLE queue_items;--" OR '1'='1 \\' %' OR 1=1 --`;
    const item = await submit(t, "catalog", itemBody(1, { text, reason: "spam_model" }));
    expect(item.text).toBe(text);
    const read = await call(t, "get", `/v1/queue/${item.id}`, { cookie: moderator.cookie });
    expect(read.body.text).toBe(text);
    for (const path of [`/v1/queue/x' OR '1'='1`, `/v1/queue/1;DROP TABLE audit_log`]) {
      const res = await call(t, "get", path, { cookie: moderator.cookie });
      expect([400, 404], path).toContain(res.status);
    }
    const noted = await call(t, "post", decisionPath(item.id), { cookie: moderator.cookie, body: { decision: "approve", note: text.slice(0, 200) } });
    expect(noted.body.note).toBe(text.slice(0, 200));
    expect((await call(t, "get", "/v1/audit", { cookie: moderator.cookie })).body.items[0].note).toBe(text.slice(0, 200));
    expect((await call(t, "get", "/v1/queue", { cookie: moderator.cookie })).body.total).toBe(0);
  });

  it("T-SEC-005: [moderation] role matrix: only the listed callers and roles succeed", async () => {
    const t = buildTestApp();
    const moderator = signedIn(t, "moderator");
    const buyer = signedIn(t, "buyer");
    const seller = signedIn(t, "seller");
    const item = await submit(t, "catalog", itemBody(1));
    const cookies = { moderator: moderator.cookie, buyer: buyer.cookie, seller: seller.cookie, none: undefined } as const;
    for (const [who, expected] of Object.entries({ moderator: 200, buyer: 403, seller: 403, none: 401 })) {
      for (const path of ["/v1/queue", `/v1/queue/${item.id}`, "/v1/audit"]) {
        const res = await call(t, "get", path, { cookie: cookies[who as keyof typeof cookies] });
        expect(res.status, `${who} ${path}`).toBe(expected);
      }
    }
    for (const caller of ["web", "catalog", "community", "orders"] as const) {
      const res = await call(t, "post", "/internal/v1/queue", { caller, body: itemBody(5, caller === "orders" ? { sourceType: "order" } : caller === "community" ? { sourceType: "message" } : {}) });
      if (caller === "web") expect(res.status, "web queue post").toBe(403);
      else expect(res.status, `${caller} queue post`).toBe(201);
    }
    for (const caller of ["catalog", "community", "orders"] as const) {
      const res = await call(t, "get", "/v1/queue", { caller, cookie: moderator.cookie });
      expect(res.status, `${caller} reads the queue`).toBe(403);
      expect(res.body.error.code).toBe("E_FORBIDDEN");
    }
    const decided = await call(t, "post", decisionPath(item.id), { cookie: moderator.cookie, body: { decision: "approve" } });
    expect(decided.status).toBe(200);
  });

  it("T-SEC-006: [moderation] the service refuses a direct call that skips web", async () => {
    const t = buildTestApp();
    const moderator = signedIn(t);
    const item = await submit(t, "catalog", itemBody(1));
    const direct = await call(t, "post", decisionPath(item.id), { caller: null, cookie: moderator.cookie, body: { decision: "approve" } });
    expect(direct.status).toBe(401);
    expect(direct.body.error.code).toBe("E_SERVICE_AUTH");
    const otherService = await call(t, "post", decisionPath(item.id), { caller: "catalog", cookie: moderator.cookie, body: { decision: "approve" } });
    expect(otherService.status).toBe(403);
    expect(otherService.body.error.code).toBe("E_FORBIDDEN");
    const noSession = await call(t, "post", decisionPath(item.id), { body: { decision: "approve" } });
    expect(noSession.status).toBe(401);
    expect(noSession.body.error.code).toBe("E_UNAUTHENTICATED");
    expect(t.owners.calls).toHaveLength(0);
    expect(t.store.rows[0]?.status).toBe("open");
  });

  it("T-SEC-007: [moderation] the address limit answers 429 before the body is read", async () => {
    const t = buildTestApp({ limits: { addressMax: 3 } });
    for (let i = 0; i < 3; i += 1) expect((await call(t, "get", "/health", { caller: null })).status).toBe(200);
    const big = await call(t, "post", "/internal/v1/queue", { caller: "catalog", rawBody: JSON.stringify({ text: "x".repeat(20000) }) });
    expect(big.status).toBe(429);
    expect(big.body.error.code).toBe("E_RATE_LIMIT");
    expect(Number(big.headers["retry-after"])).toBeGreaterThan(0);
    t.clock.now += 60_000;
    expect((await call(t, "get", "/health", { caller: null })).status).toBe(200);
  });

  it("T-SEC-008: [moderation] the client IP limit answers 429 on user endpoints and not on the owner endpoint", async () => {
    const t = buildTestApp({ limits: { clientIpMax: 4 } });
    const moderator = signedIn(t);
    for (let i = 0; i < 4; i += 1) expect((await call(t, "get", "/v1/queue", { cookie: moderator.cookie, ip: "10.7.0.1" })).status).toBe(200);
    const fifth = await call(t, "get", "/v1/queue", { cookie: moderator.cookie, ip: "10.7.0.1" });
    expect(fifth.status).toBe(429);
    expect(fifth.body.error.code).toBe("E_RATE_LIMIT");
    expect((await call(t, "get", "/v1/queue", { cookie: moderator.cookie, ip: "10.7.0.2" })).status).toBe(200);
    for (let n = 1; n <= 6; n += 1) expect((await call(t, "post", "/internal/v1/queue", { caller: "catalog", body: itemBody(n), ip: "10.7.0.1" })).status).toBe(201);
  });

  it("T-SEC-009: [moderation] a body over 16384 bytes is E_TOO_LARGE and nothing is written", async () => {
    const t = buildTestApp();
    const res = await call(t, "post", "/internal/v1/queue", { caller: "catalog", rawBody: JSON.stringify({ ...itemBody(1), text: "d".repeat(16400) }) });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe("E_TOO_LARGE");
    expect(t.store.rows).toHaveLength(0);
  });

  it("T-SEC-010: [moderation] a field over its cap is E_VALIDATION and nothing is written", async () => {
    const t = buildTestApp();
    const moderator = signedIn(t);
    const item = await submit(t, "catalog", itemBody(1));
    const cases: Record<string, unknown>[] = [{ text: "m".repeat(2001) }, { text: "" }, { text: 5 }, { sourceId: "not-a-uuid" }, { reason: "r".repeat(61) }, { sourceType: "user" }];
    for (const change of cases) {
      const res = await call(t, "post", "/internal/v1/queue", { caller: "catalog", body: { ...itemBody(2), ...change } });
      expect(res.status, JSON.stringify(change).slice(0, 80)).toBe(400);
      expect(res.body.error.code).toBe("E_VALIDATION");
    }
    expect(t.store.rows).toHaveLength(1);
    expect((await call(t, "get", "/v1/queue", { cookie: "a".repeat(4097) })).status).toBe(400);
    expect((await call(t, "get", "/v1/queue?page=0", { cookie: moderator.cookie })).status).toBe(400);
    expect((await call(t, "get", "/v1/queue?page=10000", { cookie: moderator.cookie })).status).toBe(400);
    expect((await call(t, "post", "/internal/v1/queue", { caller: "catalog", body: { ...itemBody(3), text: "m".repeat(2000) } })).status).toBe(201);
    expect((await call(t, "post", decisionPath(item.id), { cookie: moderator.cookie, body: { decision: "approve", note: "n".repeat(501) } })).status).toBe(400);
  });

  it("T-SEC-021: [moderation] text with a script tag, quotes and spaces is stored unchanged", async () => {
    const t = buildTestApp();
    const moderator = signedIn(t);
    const text = `  <script>alert("x")</script> & 'quotes' \u00e9\t\n  `;
    const item = await submit(t, "community", itemBody(1, { sourceType: "message", text }));
    expect(item.text).toBe(text);
    expect(t.store.rows[0]?.textCopy).toBe(text);
    const read = await call(t, "get", `/v1/queue/${item.id}`, { cookie: moderator.cookie });
    expect(read.body.text).toBe(text);
  });

  it("T-SEC-028: [moderation] an internal error is a generic E_INTERNAL", async () => {
    const secretPath = "/srv/moderation/secret-config.ts";
    const t = buildTestApp({ queue: (store) => failingFind(store, `boom at ${secretPath} token=TOKEN_VALUE`) });
    const moderator = signedIn(t);
    const res = await call(t, "get", `/v1/queue/${id}`, { cookie: moderator.cookie });
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: { code: "E_INTERNAL", message: "Something went wrong.", requestId: res.headers["x-request-id"] } });
    const text = JSON.stringify(res.body) + JSON.stringify(res.headers);
    for (const leak of [secretPath, "TOKEN_VALUE", "boom", "at ", "node_modules"]) expect(text).not.toContain(leak);
  });

  it("T-SEC-029: [moderation] the error log line has only the fixed fields", async () => {
    const t = buildTestApp({ queue: (store) => failingFind(store, "boom at /srv/moderation/secret-config.ts") });
    const moderator = signedIn(t);
    await call(t, "get", `/v1/queue/${id}`, { cookie: moderator.cookie });
    const line = t.logs.find((l) => l.includes("E_INTERNAL"));
    expect(line).toBeDefined();
    const entry = JSON.parse(line ?? "{}") as Record<string, unknown>;
    expect(entry["level"]).toBe("error");
    expect(entry["status"]).toBe(500);
    expect(entry["caller"]).toBe("web");
    expect(line).not.toMatch(/boom|secret-config|stack|\bat \w|node_modules/);
  });

  it("T-SEC-033: [moderation] no CORS header is sent and the security headers are set", async () => {
    const t = buildTestApp();
    const res = await call(t, "get", "/health", { caller: null }).set("Origin", "http://web.test");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.headers["x-powered-by"]).toBeUndefined();
    const refused = await call(t, "get", "/v1/queue", { caller: null }).set("Origin", "http://web.test");
    expect(refused.headers["access-control-allow-origin"]).toBeUndefined();
    const preflight = await call(t, "post", "/v1/queue/x/decision", { caller: null }).set("Origin", "http://web.test");
    expect(preflight.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

/** A store whose lookup by id fails with a message that holds a path and a token. */
function failingFind(store: QueueRepository, message: string): QueueRepository {
  const broken: QueueRepository = Object.create(store) as QueueRepository;
  broken.findById = async () => {
    throw new Error(message);
  };
  return broken;
}
