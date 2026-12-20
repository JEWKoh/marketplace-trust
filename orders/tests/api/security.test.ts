import { describe, expect, it } from "vitest";
import type { OrderRepository } from "../../src/domain/ports.js";
import { buildTestApp, call, listingOf, orderBody, placeOrder, signedIn, validAddress } from "../helpers/test-app.js";

const id = "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e";

describe("input, limits and errors (NF-SEC-01 to NF-SEC-05, NF-SEC-15, NF-SEC-17)", () => {
  it("T-SEC-001: [orders] an unknown field is E_VALIDATION on every body and query", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    const made = await placeOrder(t, buyer, [mug]);
    const base = orderBody([mug]);
    const address = base["address"] as Record<string, unknown>;
    const bodies: unknown[] = [
      { ...base, admin: true },
      { ...base, lines: [{ listingId: mug.id, quantity: 1, admin: true }] },
      { ...base, address: { ...address, admin: true } },
      { ...base, payment: { method: "demo", admin: true } },
    ];
    for (const body of bodies) {
      const res = await call(t, "post", "/v1/orders", { cookie: buyer.cookie, body });
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.body.error.code).toBe("E_VALIDATION");
    }
    const status = await call(t, "patch", `/internal/v1/orders/${made.id}/status`, { caller: "moderation", body: { status: "blocked", admin: true } });
    expect(status.status).toBe(400);
    for (const path of ["/v1/orders?unknown=1", "/v1/orders?page=1&sort=newest", "/v1/seller/orders?q=a", `/internal/v1/eligibility?buyerId=u1&listingId=${id}&x=1`]) {
      const res = await call(t, "get", path, { cookie: seller.cookie, caller: path.startsWith("/internal") ? "community" : "web" });
      expect(res.status, path).toBe(400);
    }
    const notJson = await call(t, "post", "/v1/orders", { cookie: buyer.cookie, rawBody: "{not json" });
    expect(notJson.status).toBe(400);
    expect(notJson.body.error.code).toBe("E_VALIDATION");
    const noBody = await call(t, "post", "/v1/orders", { cookie: buyer.cookie });
    expect(noBody.status).toBe(400);
    expect(t.store.rows).toHaveLength(1);
  });

  it("T-SEC-005: [orders] role matrix: only the listed callers and roles succeed", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const moderator = signedIn(t, "moderator");
    const mug = listingOf(t, seller);
    const made = await placeOrder(t, buyer, [mug]);
    const matrix: { method: "get" | "patch"; path: string; allowed: string[]; body?: unknown }[] = [
      { method: "get", path: `/internal/v1/eligibility?buyerId=${buyer.userId}&listingId=${mug.id}`, allowed: ["community"] },
      { method: "patch", path: `/internal/v1/orders/${made.id}/status`, allowed: ["moderation"], body: { status: "blocked" } },
    ];
    for (const row of matrix) {
      for (const caller of ["web", "community", "moderation"] as const) {
        const res = await call(t, row.method, row.path, { caller, body: row.body });
        if (row.allowed.includes(caller)) expect(res.status, `${caller} ${row.path}`).toBe(200);
        else {
          expect(res.status, `${caller} ${row.path}`).toBe(403);
          expect(res.body.error.code).toBe("E_FORBIDDEN");
        }
      }
    }
    const userRows: { method: "get" | "post"; path: string; body?: unknown; by: Record<string, number> }[] = [
      { method: "post", path: "/v1/orders", body: orderBody([listingOf(t, signedIn(t, "seller"))]), by: { buyer: 201, moderator: 201, seller: 201, none: 401 } },
      { method: "get", path: "/v1/orders", by: { seller: 200, buyer: 200, moderator: 200, none: 401 } },
      { method: "get", path: `/v1/orders/${made.id}`, by: { buyer: 200, seller: 404, moderator: 404, none: 401 } },
      { method: "get", path: "/v1/seller/orders", by: { seller: 200, buyer: 403, moderator: 403, none: 401 } },
    ];
    const cookies: Record<string, string | undefined> = { seller: seller.cookie, buyer: buyer.cookie, moderator: moderator.cookie, none: undefined };
    for (const row of userRows) {
      for (const [who, expected] of Object.entries(row.by)) {
        const res = await call(t, row.method, row.path, { cookie: cookies[who], body: row.body });
        expect(res.status, `${who} ${row.path}`).toBe(expected);
      }
    }
  });

  it("T-SEC-006: [orders] the service refuses a direct call that skips web", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const body = orderBody([listingOf(t, seller)]);
    const direct = await call(t, "post", "/v1/orders", { caller: null, cookie: buyer.cookie, body });
    expect(direct.status).toBe(401);
    expect(direct.body.error.code).toBe("E_SERVICE_AUTH");
    const otherService = await call(t, "post", "/v1/orders", { caller: "community", cookie: buyer.cookie, body });
    expect(otherService.status).toBe(403);
    expect(otherService.body.error.code).toBe("E_FORBIDDEN");
    const noSession = await call(t, "post", "/v1/orders", { body });
    expect(noSession.status).toBe(401);
    expect(noSession.body.error.code).toBe("E_UNAUTHENTICATED");
    expect(t.store.rows).toHaveLength(0);
  });

  it("T-SEC-007: [orders] the address limit answers 429 before the body is read", async () => {
    const t = buildTestApp({ limits: { addressMax: 3 } });
    for (let i = 0; i < 3; i += 1) expect((await call(t, "get", "/health", { caller: null })).status).toBe(200);
    const big = await call(t, "post", "/v1/orders", { rawBody: JSON.stringify({ lines: "x".repeat(20000) }) });
    expect(big.status).toBe(429);
    expect(big.body.error.code).toBe("E_RATE_LIMIT");
    expect(Number(big.headers["retry-after"])).toBeGreaterThan(0);
    t.clock.now += 60_000;
    expect((await call(t, "get", "/health", { caller: null })).status).toBe(200);
  });

  it("T-SEC-008: [orders] the client IP limit answers 429 on user endpoints", async () => {
    const t = buildTestApp({ limits: { clientIpMax: 4 } });
    const buyer = signedIn(t, "buyer");
    for (let i = 0; i < 4; i += 1) expect((await call(t, "get", "/v1/orders", { cookie: buyer.cookie, ip: "10.7.0.1" })).status).toBe(200);
    const fifth = await call(t, "get", "/v1/orders", { cookie: buyer.cookie, ip: "10.7.0.1" });
    expect(fifth.status).toBe(429);
    expect(fifth.body.error.code).toBe("E_RATE_LIMIT");
    expect((await call(t, "get", "/v1/orders", { cookie: buyer.cookie, ip: "10.7.0.2" })).status).toBe(200);
    for (let i = 0; i < 6; i += 1) expect((await call(t, "get", `/internal/v1/eligibility?buyerId=u1&listingId=${id}`, { caller: "community", ip: "10.7.0.1" })).status).toBe(200);
  });

  it("T-SEC-009: [orders] a body over 16384 bytes is E_TOO_LARGE and nothing is written", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const body = { ...orderBody([listingOf(t, seller)]), address: { ...validAddress, line1: "d".repeat(16400) } };
    const res = await call(t, "post", "/v1/orders", { cookie: buyer.cookie, rawBody: JSON.stringify(body) });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe("E_TOO_LARGE");
    expect(t.store.rows).toHaveLength(0);
  });

  it("T-SEC-010: [orders] a field over its cap is E_VALIDATION and nothing is written", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    const lines = Array.from({ length: 11 }, () => ({ listingId: listingOf(t, seller).id }));
    const cases: Record<string, unknown>[] = [
      { address: { ...validAddress, name: "n".repeat(101) } },
      { address: { ...validAddress, line1: "l".repeat(101) } },
      { address: { ...validAddress, city: "" } },
      { address: { ...validAddress, postcode: "p".repeat(101) } },
      { address: { ...validAddress, country: "" } },
      { address: { ...validAddress, country: 5 } },
      { lines: [] },
      { lines },
      { lines: [{ listingId: mug.id, quantity: 0 }] },
      { lines: [{ listingId: mug.id, quantity: 11 }] },
      { lines: [{ listingId: mug.id, quantity: 1.5 }] },
      { lines: [{ listingId: mug.id, quantity: "2" }] },
      { lines: [{ listingId: mug.id, quantity: 1 }, { listingId: mug.id, quantity: 1 }] },
      { lines: [{ listingId: "not-a-uuid", quantity: 1 }] },
    ];
    for (const change of cases) {
      const res = await call(t, "post", "/v1/orders", { cookie: buyer.cookie, body: { ...orderBody([mug]), ...change } });
      expect(res.status, JSON.stringify(change).slice(0, 80)).toBe(400);
      expect(res.body.error.code).toBe("E_VALIDATION");
    }
    expect(t.store.rows).toHaveLength(0);
    expect((await call(t, "get", "/v1/orders", { cookie: "a".repeat(4097) })).status).toBe(400);
    const edge = { address: { name: "n".repeat(100), line1: "l".repeat(100), city: "c".repeat(100), postcode: "p".repeat(100), country: "y".repeat(100) } };
    expect((await call(t, "post", "/v1/orders", { cookie: buyer.cookie, body: { ...orderBody([mug]), ...edge } })).status).toBe(201);
  });

  it("T-SEC-028: [orders] an internal error is a generic E_INTERNAL", async () => {
    const secretPath = "/srv/orders/secret-config.ts";
    const t = buildTestApp({ orders: (store) => failingFind(store, `boom at ${secretPath} token=TOKEN_VALUE`) });
    const res = await call(t, "patch", `/internal/v1/orders/${id}/status`, { caller: "moderation", body: { status: "blocked" } });
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: { code: "E_INTERNAL", message: "Something went wrong.", requestId: res.headers["x-request-id"] } });
    const text = JSON.stringify(res.body) + JSON.stringify(res.headers);
    for (const leak of [secretPath, "TOKEN_VALUE", "boom", "at ", "node_modules"]) expect(text).not.toContain(leak);
  });

  it("T-SEC-029: [orders] the error log line has only the fixed fields", async () => {
    const t = buildTestApp({ orders: (store) => failingFind(store, "boom at /srv/orders/secret-config.ts") });
    await call(t, "patch", `/internal/v1/orders/${id}/status`, { caller: "moderation", body: { status: "blocked" } });
    const line = t.logs.find((l) => l.includes("E_INTERNAL"));
    expect(line).toBeDefined();
    const entry = JSON.parse(line ?? "{}") as Record<string, unknown>;
    expect(entry["level"]).toBe("error");
    expect(entry["status"]).toBe(500);
    expect(entry["caller"]).toBe("moderation");
    expect(line).not.toMatch(/boom|secret-config|stack|\bat \w|node_modules/);
  });

  it("T-SEC-033: [orders] no CORS header is sent and the security headers are set", async () => {
    const t = buildTestApp();
    const res = await call(t, "get", "/health", { caller: null }).set("Origin", "http://web.test");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.headers["x-powered-by"]).toBeUndefined();
    const refused = await call(t, "get", "/v1/orders", { caller: null }).set("Origin", "http://web.test");
    expect(refused.headers["access-control-allow-origin"]).toBeUndefined();
    const preflight = await call(t, "post", "/v1/orders", { caller: null }).set("Origin", "http://web.test");
    expect(preflight.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

/** A store whose lookup by id fails with a message that holds a path and a token. */
function failingFind(store: OrderRepository, message: string): OrderRepository {
  const broken: OrderRepository = Object.create(store) as OrderRepository;
  broken.findById = async () => {
    throw new Error(message);
  };
  return broken;
}
