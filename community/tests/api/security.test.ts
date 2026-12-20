import { describe, expect, it } from "vitest";
import type { MessageRepository } from "../../src/domain/ports.js";
import { buildTestApp, call, listingOf, sendMessage, signedIn, threadPath } from "../helpers/test-app.js";

const id = "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e";

describe("input, limits and errors (NF-SEC-01 to NF-SEC-05, NF-SEC-11, NF-SEC-15, NF-SEC-17)", () => {
  it("T-SEC-001: [community] an unknown field is E_VALIDATION on every body and query", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    const sent = await sendMessage(t, buyer, mug);
    const bodies: unknown[] = [{ listingId: mug.id, body: "Hello", admin: true }, { listingId: mug.id, body: "Hello", buyerId: buyer.userId, admin: true }];
    for (const body of bodies) {
      const res = await call(t, "post", "/v1/messages", { cookie: buyer.cookie, body });
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.body.error.code).toBe("E_VALIDATION");
    }
    const status = await call(t, "patch", `/internal/v1/messages/${sent.id}/status`, { caller: "moderation", body: { status: "blocked", admin: true } });
    expect(status.status).toBe(400);
    for (const path of ["/v1/inbox?unknown=1", "/v1/inbox?page=1&sort=newest", `${threadPath(mug.id, buyer.userId)}?q=a`]) {
      const res = await call(t, "get", path, { cookie: buyer.cookie });
      expect(res.status, path).toBe(400);
    }
    const notJson = await call(t, "post", "/v1/messages", { cookie: buyer.cookie, rawBody: "{not json" });
    expect(notJson.status).toBe(400);
    expect(notJson.body.error.code).toBe("E_VALIDATION");
    expect((await call(t, "post", "/v1/messages", { cookie: buyer.cookie })).status).toBe(400);
    expect(t.store.rows).toHaveLength(1);
  });

  it("T-SEC-003: [community] injection strings are stored and read back as data", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller, { title: `Robert'); DROP TABLE messages;--` });
    const text = `Robert'); DROP TABLE messages;--" OR '1'='1 \\' %' OR 1=1 --`;
    const sent = await sendMessage(t, buyer, mug, text);
    expect(sent.body).toBe(text);
    const read = await call(t, "get", threadPath(mug.id, buyer.userId), { cookie: buyer.cookie });
    expect(read.body.items.map((m: { body: string }) => m.body)).toEqual([text]);
    for (const path of [threadPath(mug.id, "x' OR '1'='1"), threadPath("x' OR '1'='1", buyer.userId)]) {
      const res = await call(t, "get", path, { cookie: buyer.cookie });
      expect([400, 404], path).toContain(res.status);
    }
    expect((await call(t, "get", "/v1/inbox", { cookie: buyer.cookie })).body.total).toBe(1);
  });

  it("T-SEC-005: [community] role matrix: only the listed callers and roles succeed", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const moderator = signedIn(t, "moderator");
    const mug = listingOf(t, seller);
    const sent = await sendMessage(t, buyer, mug);
    const matrix: { method: "patch"; path: string; allowed: string[]; body: unknown }[] = [
      { method: "patch", path: `/internal/v1/messages/${sent.id}/status`, allowed: ["moderation"], body: { status: "blocked" } },
    ];
    for (const row of matrix) {
      for (const caller of ["web", "moderation"] as const) {
        const res = await call(t, row.method, row.path, { caller, body: row.body });
        if (row.allowed.includes(caller)) expect(res.status, `${caller} ${row.path}`).toBe(200);
        else {
          expect(res.status, `${caller} ${row.path}`).toBe(403);
          expect(res.body.error.code).toBe("E_FORBIDDEN");
        }
      }
    }
    const cookies: Record<string, string | undefined> = { seller: seller.cookie, buyer: buyer.cookie, moderator: moderator.cookie, none: undefined };
    const other = listingOf(t, signedIn(t, "seller"));
    // Any signed-in user who is not the seller of the listing may write about it. Anyone may read an own inbox.
    for (const [who, expected] of Object.entries({ buyer: 201, moderator: 201, seller: 201, none: 401 })) {
      t.clock.now += 60_000;
      const res = await call(t, "post", "/v1/messages", { cookie: cookies[who], body: { listingId: other.id, body: "Hello" }, ip: `10.5.0.${who.length}` });
      expect(res.status, `${who} post`).toBe(expected);
    }
    for (const [who, expected] of Object.entries({ buyer: 200, seller: 200, moderator: 200, none: 401 })) {
      const res = await call(t, "get", "/v1/inbox", { cookie: cookies[who] });
      expect(res.status, `${who} inbox`).toBe(expected);
    }
    expect((await call(t, "get", threadPath(mug.id, buyer.userId), { cookie: moderator.cookie })).status).toBe(404);
    expect((await call(t, "get", threadPath(mug.id, buyer.userId))).status).toBe(401);
  });

  it("T-SEC-006: [community] the service refuses a direct call that skips web", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const body = { listingId: listingOf(t, seller).id, body: "Hello" };
    const direct = await call(t, "post", "/v1/messages", { caller: null, cookie: buyer.cookie, body });
    expect(direct.status).toBe(401);
    expect(direct.body.error.code).toBe("E_SERVICE_AUTH");
    const otherService = await call(t, "post", "/v1/messages", { caller: "moderation", cookie: buyer.cookie, body });
    expect(otherService.status).toBe(403);
    expect(otherService.body.error.code).toBe("E_FORBIDDEN");
    const noSession = await call(t, "post", "/v1/messages", { body });
    expect(noSession.status).toBe(401);
    expect(noSession.body.error.code).toBe("E_UNAUTHENTICATED");
    expect(t.store.rows).toHaveLength(0);
  });

  it("T-SEC-007: [community] the address limit answers 429 before the body is read", async () => {
    const t = buildTestApp({ limits: { addressMax: 3 } });
    for (let i = 0; i < 3; i += 1) expect((await call(t, "get", "/health", { caller: null })).status).toBe(200);
    const big = await call(t, "post", "/v1/messages", { rawBody: JSON.stringify({ body: "x".repeat(20000) }) });
    expect(big.status).toBe(429);
    expect(big.body.error.code).toBe("E_RATE_LIMIT");
    expect(Number(big.headers["retry-after"])).toBeGreaterThan(0);
    t.clock.now += 60_000;
    expect((await call(t, "get", "/health", { caller: null })).status).toBe(200);
  });

  it("T-SEC-008: [community] the client IP limit answers 429 on user endpoints and not on internal ones", async () => {
    const t = buildTestApp({ limits: { clientIpMax: 4 } });
    const buyer = signedIn(t, "buyer");
    for (let i = 0; i < 4; i += 1) expect((await call(t, "get", "/v1/inbox", { cookie: buyer.cookie, ip: "10.7.0.1" })).status).toBe(200);
    const fifth = await call(t, "get", "/v1/inbox", { cookie: buyer.cookie, ip: "10.7.0.1" });
    expect(fifth.status).toBe(429);
    expect(fifth.body.error.code).toBe("E_RATE_LIMIT");
    expect((await call(t, "get", "/v1/inbox", { cookie: buyer.cookie, ip: "10.7.0.2" })).status).toBe(200);
    for (let i = 0; i < 6; i += 1) expect((await call(t, "patch", `/internal/v1/messages/${id}/status`, { caller: "moderation", body: { status: "published" }, ip: "10.7.0.1" })).status).toBe(404);
  });

  it("T-SEC-009: [community] a body over 16384 bytes is E_TOO_LARGE and nothing is written", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const body = { listingId: listingOf(t, seller).id, body: "d".repeat(16400) };
    const res = await call(t, "post", "/v1/messages", { cookie: buyer.cookie, rawBody: JSON.stringify(body) });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe("E_TOO_LARGE");
    expect(t.store.rows).toHaveLength(0);
  });

  it("T-SEC-010: [community] a field over its cap is E_VALIDATION and nothing is written", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    const cases: Record<string, unknown>[] = [{ body: "m".repeat(1001) }, { body: "" }, { body: 5 }, { listingId: "not-a-uuid" }, { listingId: 7 }, { buyerId: "b".repeat(65) }, { buyerId: "" }];
    for (const change of cases) {
      const res = await call(t, "post", "/v1/messages", { cookie: buyer.cookie, body: { listingId: mug.id, body: "Hello", ...change } });
      expect(res.status, JSON.stringify(change).slice(0, 80)).toBe(400);
      expect(res.body.error.code).toBe("E_VALIDATION");
    }
    expect(t.store.rows).toHaveLength(0);
    expect((await call(t, "get", "/v1/inbox", { cookie: "a".repeat(4097) })).status).toBe(400);
    expect((await call(t, "get", "/v1/inbox?page=0", { cookie: buyer.cookie })).status).toBe(400);
    expect((await call(t, "get", "/v1/inbox?page=10000", { cookie: buyer.cookie })).status).toBe(400);
    expect((await call(t, "post", "/v1/messages", { cookie: buyer.cookie, body: { listingId: mug.id, body: "m".repeat(1000) } })).status).toBe(201);
  });

  it("T-SEC-021: [community] text with a script tag, quotes and spaces is stored unchanged", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    const text = `  <script>alert("x")</script> & 'quotes' \u00e9\t\n  `;
    const sent = await sendMessage(t, buyer, mug, text);
    expect(sent.body).toBe(text);
    expect(t.store.rows[0]?.body).toBe(text);
    expect(t.scorerCalls[0]?.text).toBe(text);
    const read = await call(t, "get", threadPath(mug.id, buyer.userId), { cookie: seller.cookie });
    expect(read.body.items[0].body).toBe(text);
  });

  it("T-SEC-028: [community] an internal error is a generic E_INTERNAL", async () => {
    const secretPath = "/srv/community/secret-config.ts";
    const t = buildTestApp({ messages: (store) => failingFind(store, `boom at ${secretPath} token=TOKEN_VALUE`) });
    const res = await call(t, "patch", `/internal/v1/messages/${id}/status`, { caller: "moderation", body: { status: "blocked" } });
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: { code: "E_INTERNAL", message: "Something went wrong.", requestId: res.headers["x-request-id"] } });
    const text = JSON.stringify(res.body) + JSON.stringify(res.headers);
    for (const leak of [secretPath, "TOKEN_VALUE", "boom", "at ", "node_modules"]) expect(text).not.toContain(leak);
  });

  it("T-SEC-029: [community] the error log line has only the fixed fields", async () => {
    const t = buildTestApp({ messages: (store) => failingFind(store, "boom at /srv/community/secret-config.ts") });
    await call(t, "patch", `/internal/v1/messages/${id}/status`, { caller: "moderation", body: { status: "blocked" } });
    const line = t.logs.find((l) => l.includes("E_INTERNAL"));
    expect(line).toBeDefined();
    const entry = JSON.parse(line ?? "{}") as Record<string, unknown>;
    expect(entry["level"]).toBe("error");
    expect(entry["status"]).toBe(500);
    expect(entry["caller"]).toBe("moderation");
    expect(line).not.toMatch(/boom|secret-config|stack|\bat \w|node_modules/);
  });

  it("T-SEC-033: [community] no CORS header is sent and the security headers are set", async () => {
    const t = buildTestApp();
    const res = await call(t, "get", "/health", { caller: null }).set("Origin", "http://web.test");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.headers["x-powered-by"]).toBeUndefined();
    const refused = await call(t, "get", "/v1/inbox", { caller: null }).set("Origin", "http://web.test");
    expect(refused.headers["access-control-allow-origin"]).toBeUndefined();
    const preflight = await call(t, "post", "/v1/messages", { caller: null }).set("Origin", "http://web.test");
    expect(preflight.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

/** A store whose lookup by id fails with a message that holds a path and a token. */
function failingFind(store: MessageRepository, message: string): MessageRepository {
  const broken: MessageRepository = Object.create(store) as MessageRepository;
  broken.findById = async () => {
    throw new Error(message);
  };
  return broken;
}
