import { describe, expect, it } from "vitest";
import type { ListingRepository } from "../../src/domain/ports.js";
import { buildTestApp, call, createListing, signedIn, validListing } from "../helpers/test-app.js";

const id = "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e";

describe("input, limits and errors (NF-SEC-01 to NF-SEC-05, NF-SEC-15, NF-SEC-17)", () => {
  it("T-SEC-001: [catalog] an unknown field is E_VALIDATION on every body and query", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const made = await createListing(t, seller);
    const bodies: ["post" | "patch", string, unknown, "web" | "moderation"][] = [
      ["post", "/v1/listings", { ...validListing, admin: true }, "web"],
      ["patch", `/v1/listings/${made.id}`, { title: "x", admin: true }, "web"],
      ["post", `/v1/listings/${made.id}/archive`, { admin: true }, "web"],
      ["patch", `/internal/v1/listings/${made.id}/status`, { status: "published", admin: true }, "moderation"],
    ];
    for (const [method, path, body, caller] of bodies) {
      const res = await call(t, method, path, { caller, cookie: seller.cookie, body });
      expect(res.status, path).toBe(400);
      expect(res.body.error.code).toBe("E_VALIDATION");
    }
    for (const path of ["/v1/listings?unknown=1", "/v1/listings?feed=home&q=a", "/v1/me/listings?sort=newest", `/v1/sellers/${seller.userId}/listings?q=a`]) {
      const res = await call(t, "get", path, { cookie: seller.cookie });
      expect(res.status, path).toBe(400);
    }
    const notJson = await call(t, "post", "/v1/listings", { cookie: seller.cookie, rawBody: "{not json" });
    expect(notJson.status).toBe(400);
    expect(notJson.body.error.code).toBe("E_VALIDATION");
    expect(t.store.rows).toHaveLength(1);
  });

  it("T-SEC-005: [catalog] role matrix: only the listed callers and roles succeed", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const moderator = signedIn(t, "moderator");
    const made = await createListing(t, seller);
    const matrix: { method: "get" | "post" | "patch"; path: string; allowed: string[]; body?: unknown }[] = [
      { method: "get", path: "/v1/categories", allowed: ["web"] },
      { method: "get", path: "/v1/listings", allowed: ["web"] },
      { method: "get", path: `/v1/listings/${made.id}`, allowed: ["web"] },
      { method: "get", path: "/v1/pictures", allowed: ["web"] },
      { method: "get", path: `/v1/sellers/${seller.userId}/listings`, allowed: ["web"] },
      { method: "get", path: `/internal/v1/listings/${made.id}`, allowed: ["community", "orders"] },
      { method: "patch", path: `/internal/v1/listings/${made.id}/status`, allowed: ["moderation"], body: { status: "blocked" } },
    ];
    for (const row of matrix) {
      for (const caller of ["web", "community", "orders", "moderation"] as const) {
        const res = await call(t, row.method, row.path, { caller, body: row.body });
        if (row.allowed.includes(caller)) expect(res.status, `${caller} ${row.path}`).toBe(200);
        else {
          expect(res.status, `${caller} ${row.path}`).toBe(403);
          expect(res.body.error.code).toBe("E_FORBIDDEN");
        }
      }
    }
    const editable = await createListing(t, seller, { title: "Still published" });
    const userRows: { method: "get" | "post" | "patch"; path: string; body?: unknown; by: Record<string, number> }[] = [
      { method: "post", path: "/v1/listings", body: validListing, by: { seller: 201, buyer: 403, moderator: 403, none: 401 } },
      { method: "get", path: "/v1/me/listings", by: { seller: 200, buyer: 403, moderator: 403, none: 401 } },
      { method: "patch", path: `/v1/listings/${editable.id}`, body: { title: "Again" }, by: { seller: 200, buyer: 403, moderator: 403, none: 401 } },
      { method: "post", path: `/v1/listings/${made.id}/archive`, by: { seller: 200, buyer: 403, moderator: 403, none: 401 } },
    ];
    const cookies: Record<string, string | undefined> = { seller: seller.cookie, buyer: buyer.cookie, moderator: moderator.cookie, none: undefined };
    for (const row of userRows) {
      for (const [who, expected] of Object.entries(row.by)) {
        const res = await call(t, row.method, row.path, { cookie: cookies[who], body: row.body });
        expect(res.status, `${who} ${row.path}`).toBe(expected);
      }
    }
  });

  it("T-SEC-006: [catalog] the service refuses a direct call that skips web", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const direct = await call(t, "post", "/v1/listings", { caller: null, cookie: seller.cookie, body: validListing });
    expect(direct.status).toBe(401);
    expect(direct.body.error.code).toBe("E_SERVICE_AUTH");
    const otherService = await call(t, "post", "/v1/listings", { caller: "orders", cookie: seller.cookie, body: validListing });
    expect(otherService.status).toBe(403);
    expect(otherService.body.error.code).toBe("E_FORBIDDEN");
    const noSession = await call(t, "post", "/v1/listings", { body: validListing });
    expect(noSession.status).toBe(401);
    expect(noSession.body.error.code).toBe("E_UNAUTHENTICATED");
    expect(t.store.rows).toHaveLength(0);
  });

  it("T-SEC-007: [catalog] the address limit answers 429 before the body is read", async () => {
    const t = buildTestApp({ limits: { addressMax: 3 } });
    for (let i = 0; i < 3; i += 1) expect((await call(t, "get", "/health", { caller: null })).status).toBe(200);
    const big = await call(t, "post", "/v1/listings", { rawBody: JSON.stringify({ title: "x".repeat(20000) }) });
    expect(big.status).toBe(429);
    expect(big.body.error.code).toBe("E_RATE_LIMIT");
    expect(Number(big.headers["retry-after"])).toBeGreaterThan(0);
    t.clock.now += 60_000;
    expect((await call(t, "get", "/health", { caller: null })).status).toBe(200);
  });

  it("T-SEC-008: [catalog] the client IP limit answers 429 on user endpoints", async () => {
    const t = buildTestApp({ limits: { clientIpMax: 4 } });
    for (let i = 0; i < 4; i += 1) expect((await call(t, "get", "/v1/categories", { ip: "10.7.0.1" })).status).toBe(200);
    const fifth = await call(t, "get", "/v1/categories", { ip: "10.7.0.1" });
    expect(fifth.status).toBe(429);
    expect(fifth.body.error.code).toBe("E_RATE_LIMIT");
    expect((await call(t, "get", "/v1/categories", { ip: "10.7.0.2" })).status).toBe(200);
    for (let i = 0; i < 6; i += 1) expect((await call(t, "get", `/internal/v1/listings/${id}`, { caller: "orders", ip: "10.7.0.1" })).status).toBe(404);
  });

  it("T-SEC-009: [catalog] a body over 16384 bytes is E_TOO_LARGE and nothing is written", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const res = await call(t, "post", "/v1/listings", { cookie: seller.cookie, rawBody: JSON.stringify({ ...validListing, description: "d".repeat(16400) }) });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe("E_TOO_LARGE");
    expect(t.store.rows).toHaveLength(0);
  });

  it("T-SEC-010: [catalog] a field over its cap is E_VALIDATION and nothing is written", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const cases = [
      { title: "t".repeat(81) },
      { title: "" },
      { description: "d".repeat(2001) },
      { description: "" },
      { priceCents: 99 },
      { priceCents: 1000001 },
      { priceCents: 19.5 },
      { priceCents: "1800" },
    ];
    for (const change of cases) {
      const res = await call(t, "post", "/v1/listings", { cookie: seller.cookie, body: { ...validListing, ...change } });
      expect(res.status, JSON.stringify(change)).toBe(400);
      expect(res.body.error.code).toBe("E_VALIDATION");
    }
    expect((await call(t, "get", `/v1/listings?q=${"q".repeat(81)}`)).status).toBe(400);
    expect((await call(t, "get", `/v1/listings?q=${"q".repeat(80)}`)).status).toBe(200);
    expect((await call(t, "get", "/v1/me/listings", { cookie: "a".repeat(4097) })).status).toBe(400);
    expect(t.store.rows).toHaveLength(0);
  });

  it("T-SEC-028: [catalog] an internal error is a generic E_INTERNAL", async () => {
    const secretPath = "/srv/catalog/secret-config.ts";
    const t = buildTestApp({ listings: (store) => failingFind(store, `boom at ${secretPath} token=TOKEN_VALUE`) });
    const res = await call(t, "get", `/internal/v1/listings/${id}`, { caller: "orders" });
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: { code: "E_INTERNAL", message: "Something went wrong.", requestId: res.headers["x-request-id"] } });
    const text = JSON.stringify(res.body) + JSON.stringify(res.headers);
    for (const leak of [secretPath, "TOKEN_VALUE", "boom", "at ", "node_modules"]) expect(text).not.toContain(leak);
  });

  it("T-SEC-029: [catalog] the error log line has only the fixed fields", async () => {
    const t = buildTestApp({ listings: (store) => failingFind(store, "boom at /srv/catalog/secret-config.ts") });
    await call(t, "get", `/internal/v1/listings/${id}`, { caller: "orders" });
    const line = t.logs.find((l) => l.includes("E_INTERNAL"));
    expect(line).toBeDefined();
    const entry = JSON.parse(line ?? "{}") as Record<string, unknown>;
    expect(entry["level"]).toBe("error");
    expect(entry["status"]).toBe(500);
    expect(entry["caller"]).toBe("orders");
    expect(line).not.toMatch(/boom|secret-config|stack|\bat \w|node_modules/);
  });

  it("T-SEC-033: [catalog] no CORS header is sent and the security headers are set", async () => {
    const t = buildTestApp();
    const res = await call(t, "get", "/health", { caller: null }).set("Origin", "http://web.test");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.headers["x-powered-by"]).toBeUndefined();
    const refused = await call(t, "get", "/v1/categories", { caller: null }).set("Origin", "http://web.test");
    expect(refused.headers["access-control-allow-origin"]).toBeUndefined();
    const preflight = await call(t, "post", "/v1/listings", { caller: null }).set("Origin", "http://web.test");
    expect(preflight.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

/** A store whose lookup by id fails with a message that holds a path and a token. */
function failingFind(store: ListingRepository, message: string): ListingRepository {
  const broken: ListingRepository = Object.create(store) as ListingRepository;
  broken.findById = async () => {
    throw new Error(message);
  };
  return broken;
}
