import { describe, expect, it } from "vitest";
import { buildTestApp, call, goodPassword, signUp, uniqueEmail } from "../helpers/test-app.js";
import { failingUsers } from "../helpers/memory-db.js";

describe("input, limits and errors (NF-SEC-01 to NF-SEC-05, NF-SEC-15, NF-SEC-17)", () => {
  it("T-SEC-001: [identity] an unknown field is E_VALIDATION on every body", async () => {
    const t = buildTestApp();
    const bodies: [string, unknown][] = [
      ["/v1/sign-up", { name: "A", email: uniqueEmail(), password: goodPassword, admin: true }],
      ["/v1/sign-in", { email: "a@example.test", password: "x", extra: 1 }],
      ["/internal/v1/session/resolve", { cookie: "", extra: 1 }],
    ];
    for (const [path, body] of bodies) {
      const res = await call(t, "post", path, { caller: path.startsWith("/internal") ? "catalog" : "web", body, ip: "10.5.0.1" });
      expect(res.status, path).toBe(400);
      expect(res.body.error.code).toBe("E_VALIDATION");
    }
    const notJson = await call(t, "post", "/v1/sign-in", { rawBody: "{not json", ip: "10.5.0.2" });
    expect(notJson.status).toBe(400);
    expect(notJson.body.error.code).toBe("E_VALIDATION");
    expect(t.db.user).toHaveLength(0);
  });

  it("T-SEC-002: [identity] a malformed answer from Better Auth is reported as unavailable", async () => {
    const { BetterAuthGateway, AuthUnavailableError } = await import("../../src/repositories/better-auth.js");
    const broken = {
      api: {
        signUpEmail: async () => ({ headers: new Headers(), response: { user: { id: 42 } } }),
        signInEmail: async () => ({ headers: new Headers(), response: null }),
        getSession: async () => ({ session: { userId: 7 } }),
        signOut: async () => ({ headers: new Headers() }),
      },
    };
    const gateway = new BetterAuthGateway(broken as never);
    await expect(gateway.signUp({ name: "A", email: "a@example.test", password: goodPassword }, "http://web.test")).rejects.toBeInstanceOf(AuthUnavailableError);
    await expect(gateway.signIn({ email: "a@example.test", password: goodPassword }, "http://web.test")).rejects.toBeInstanceOf(AuthUnavailableError);
    await expect(gateway.sessionUserId("a=b")).rejects.toBeInstanceOf(AuthUnavailableError);
  });

  it("T-SEC-005: [identity] role matrix: only the listed callers succeed", async () => {
    const t = buildTestApp();
    const buyer = await signUp(t);
    const matrix: { method: "get" | "post"; path: string; allowed: string[]; body?: unknown; cookie?: string }[] = [
      { method: "post", path: "/internal/v1/session/resolve", allowed: ["web", "catalog", "community", "orders", "moderation"], body: { cookie: buyer.cookie } },
      { method: "get", path: `/internal/v1/users/${buyer.userId}`, allowed: ["web", "catalog", "community", "orders"] },
      { method: "get", path: `/internal/v1/users/lookup?email=${encodeURIComponent(buyer.email)}`, allowed: ["catalog", "community", "orders"] },
      { method: "post", path: "/v1/me/seller", allowed: ["web"], cookie: buyer.cookie },
    ];
    for (const row of matrix) {
      for (const caller of ["web", "catalog", "community", "orders", "moderation"] as const) {
        const res = await call(t, row.method, row.path, { caller, body: row.body, cookie: row.cookie });
        if (row.allowed.includes(caller)) {
          expect(res.status, `${caller} ${row.path}`).toBe(200);
        } else {
          expect(res.status, `${caller} ${row.path}`).toBe(403);
          expect(res.body.error.code).toBe("E_FORBIDDEN");
        }
      }
    }
  });

  it("T-SEC-006: [identity] the service refuses a direct call that skips web", async () => {
    const t = buildTestApp();
    const buyer = await signUp(t);
    const direct = await call(t, "post", "/v1/me/seller", { caller: null, cookie: buyer.cookie });
    expect(direct.status).toBe(401);
    expect(direct.body.error.code).toBe("E_SERVICE_AUTH");
    const foreignOrigin = await call(t, "post", "/v1/me/seller", { cookie: buyer.cookie, origin: "http://evil.test" });
    expect(foreignOrigin.status).toBe(403);
    expect(foreignOrigin.body.error.code).toBe("E_ORIGIN");
    const noOrigin = await call(t, "post", "/v1/sign-in", { origin: null, body: { email: "a@example.test", password: "x" } });
    expect(noOrigin.status).toBe(403);
    expect(noOrigin.body.error.code).toBe("E_ORIGIN");
    const role = (await call(t, "post", "/internal/v1/session/resolve", { caller: "catalog", body: { cookie: buyer.cookie } })).body.role;
    expect(role).toBe("buyer");
  });

  it("T-SEC-007: [identity] the address limit answers 429 before the body is read", async () => {
    const t = buildTestApp({ limits: { addressMax: 3 } });
    for (let i = 0; i < 3; i += 1) expect((await call(t, "get", "/health", { caller: null })).status).toBe(200);
    const big = await call(t, "post", "/v1/sign-in", { rawBody: JSON.stringify({ email: "a@example.test", password: "x".repeat(20000) }) });
    expect(big.status).toBe(429);
    expect(big.body.error.code).toBe("E_RATE_LIMIT");
    expect(Number(big.headers["retry-after"])).toBeGreaterThan(0);
    t.clock.now += 60_000;
    expect((await call(t, "get", "/health", { caller: null })).status).toBe(200);
  });

  it("T-SEC-008: [identity] the client IP limit answers 429 on user endpoints", async () => {
    const t = buildTestApp({ limits: { clientIpMax: 4 } });
    for (let i = 0; i < 4; i += 1) expect((await call(t, "post", "/v1/me/seller", { ip: "10.7.0.1" })).status).toBe(401);
    const fifth = await call(t, "post", "/v1/me/seller", { ip: "10.7.0.1" });
    expect(fifth.status).toBe(429);
    expect(fifth.body.error.code).toBe("E_RATE_LIMIT");
    expect((await call(t, "post", "/v1/me/seller", { ip: "10.7.0.2" })).status).toBe(401);
  });

  it("T-SEC-009: [identity] a body over 16384 bytes is E_TOO_LARGE", async () => {
    const t = buildTestApp();
    const res = await call(t, "post", "/v1/sign-up", { rawBody: JSON.stringify({ name: "a".repeat(16400), email: "a@example.test", password: goodPassword }) });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe("E_TOO_LARGE");
    expect(t.db.user).toHaveLength(0);
  });

  it("T-SEC-010: [identity] a field over its cap is E_VALIDATION", async () => {
    const t = buildTestApp();
    const cases = [
      { name: "a".repeat(61), email: uniqueEmail(), password: goodPassword },
      { name: "Ada", email: `${"a".repeat(250)}@example.test`, password: goodPassword },
      { name: "Ada", email: uniqueEmail(), password: "p".repeat(129) },
    ];
    for (const body of cases) {
      const res = await call(t, "post", "/v1/sign-up", { body, ip: "10.6.0.1" });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("E_VALIDATION");
    }
    const cookie = await call(t, "post", "/internal/v1/session/resolve", { caller: "catalog", body: { cookie: "a".repeat(4097) } });
    expect(cookie.status).toBe(400);
    const header = await call(t, "post", "/v1/me/seller", { cookie: "a".repeat(4097) });
    expect(header.status).toBe(400);
    expect(t.db.user).toHaveLength(0);
  });

  it("T-SEC-028: [identity] an internal error is a generic E_INTERNAL", async () => {
    const secretPath = "/srv/identity/secret-config.ts";
    const t = buildTestApp({ users: (db) => failingUsers(db, `boom at ${secretPath} token=TOKEN_VALUE`) });
    const res = await call(t, "get", "/internal/v1/users/someId", { caller: "catalog" });
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: { code: "E_INTERNAL", message: "Something went wrong.", requestId: res.headers["x-request-id"] } });
    const text = JSON.stringify(res.body) + JSON.stringify(res.headers);
    for (const leak of [secretPath, "TOKEN_VALUE", "boom", "at ", "node_modules"]) expect(text).not.toContain(leak);
  });

  it("T-SEC-029: [identity] the error log line has only the fixed fields", async () => {
    const t = buildTestApp({ users: (db) => failingUsers(db, "boom at /srv/identity/secret-config.ts") });
    await call(t, "get", "/internal/v1/users/someId", { caller: "catalog" });
    const line = t.logs.find((l) => l.includes("E_INTERNAL"));
    expect(line).toBeDefined();
    const entry = JSON.parse(line ?? "{}") as Record<string, unknown>;
    expect(entry["level"]).toBe("error");
    expect(entry["status"]).toBe(500);
    expect(entry["caller"]).toBe("catalog");
    expect(line).not.toMatch(/boom|secret-config|stack|\bat \w|node_modules/);
  });

  it("T-SEC-033: [identity] no CORS header is sent and the security headers are set", async () => {
    const t = buildTestApp();
    const res = await call(t, "get", "/health", { caller: null }).set("Origin", "http://web.test");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.headers["x-powered-by"]).toBeUndefined();
    const refused = await call(t, "post", "/v1/sign-in", { caller: null, body: {} }).set("Origin", "http://web.test");
    expect(refused.headers["access-control-allow-origin"]).toBeUndefined();
    const preflight = await call(t, "get", "/v1/sign-in", { caller: null }).set("Origin", "http://web.test");
    expect(preflight.headers["access-control-allow-origin"]).toBeUndefined();
  });
});
