import { describe, expect, it } from "vitest";
import { buildTestApp, call, goodPassword, makeTokens, signUp, uniqueEmail } from "../helpers/test-app.js";

describe("service tokens (NF-ZT-01 to NF-ZT-04)", () => {
  it("T-ZT-001: [identity] a missing token is E_SERVICE_AUTH", async () => {
    const t = buildTestApp();
    const paths: [string, string][] = [
      ["post", "/v1/sign-up"],
      ["post", "/v1/sign-in"],
      ["post", "/v1/sign-out"],
      ["post", "/v1/me/seller"],
      ["post", "/internal/v1/session/resolve"],
      ["get", "/internal/v1/users/abc"],
      ["get", "/internal/v1/users/lookup?email=a%40example.test"],
    ];
    for (const [method, path] of paths) {
      const res = await call(t, method as "get" | "post", path, { caller: null, body: method === "post" ? {} : undefined });
      expect(res.status, path).toBe(401);
      expect(res.body.error.code).toBe("E_SERVICE_AUTH");
    }
  });

  it("T-ZT-003: [identity] a token of another link is E_SERVICE_AUTH", async () => {
    const t = buildTestApp();
    const other = makeTokens();
    for (const token of [other.web, other.catalog, "x".repeat(40), "short"]) {
      const res = await call(t, "post", "/internal/v1/session/resolve", { caller: null, token, body: { cookie: "" } });
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("E_SERVICE_AUTH");
    }
    const prefix = await call(t, "post", "/internal/v1/session/resolve", { caller: null, token: t.tokens.web.slice(0, -1), body: { cookie: "" } });
    expect(prefix.status).toBe(401);
  });

  it("T-ZT-005: [identity] a valid token on an endpoint outside its list is E_FORBIDDEN", async () => {
    const t = buildTestApp();
    const buyer = await signUp(t);
    for (const caller of ["catalog", "community", "orders", "moderation"] as const) {
      for (const path of ["/v1/sign-up", "/v1/sign-in", "/v1/sign-out", "/v1/me/seller"]) {
        const body = path === "/v1/sign-up" ? { name: "A", email: uniqueEmail(), password: goodPassword } : undefined;
        const res = await call(t, "post", path, { caller, cookie: buyer.cookie, body });
        expect(res.status, `${caller} ${path}`).toBe(403);
        expect(res.body.error.code).toBe("E_FORBIDDEN");
      }
    }
    const moderationUser = await call(t, "get", "/internal/v1/users/abc", { caller: "moderation" });
    expect(moderationUser.status).toBe(403);
    expect(t.db.user).toHaveLength(1);
    expect((await call(t, "post", "/internal/v1/session/resolve", { caller: "catalog", body: { cookie: buyer.cookie } })).status).toBe(200);
  });

  it("T-ZT-006: [identity] the moderation token can resolve sessions and nothing else, and nothing changes", async () => {
    const t = buildTestApp();
    const buyer = await signUp(t);
    const attempts = [
      call(t, "post", "/v1/me/seller", { caller: "moderation", cookie: buyer.cookie }),
      call(t, "post", "/v1/sign-up", { caller: "moderation", body: { name: "A", email: uniqueEmail(), password: goodPassword } }),
      call(t, "get", `/internal/v1/users/lookup?email=${encodeURIComponent(buyer.email)}`, { caller: "moderation" }),
    ];
    for (const attempt of attempts) {
      const res = await attempt;
      expect([400, 403]).toContain(res.status);
    }
    expect(t.db.user).toHaveLength(1);
    expect(t.db.user[0]?.["role"]).toBe("buyer");
  });

  it("T-ZT-007: [identity] an actor field in a body is E_VALIDATION", async () => {
    const t = buildTestApp();
    const res = await call(t, "post", "/v1/sign-in", { body: { email: "a@example.test", password: "x", actor: "moderation" } });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("E_VALIDATION");
    const resolve = await call(t, "post", "/internal/v1/session/resolve", { caller: "catalog", body: { cookie: "", actor: "web" } });
    expect(resolve.status).toBe(400);
    const signUpRes = await call(t, "post", "/v1/sign-up", { body: { name: "A", email: uniqueEmail(), password: goodPassword, actorId: "u1" } });
    expect(signUpRes.status).toBe(400);
  });

  it("T-ZT-008: [identity] a write made with a service token is logged with the service name", async () => {
    const t = buildTestApp();
    await signUp(t);
    const entries = t.logs.map((l) => JSON.parse(l) as Record<string, unknown>);
    const write = entries.find((e) => e["route"] === "/v1/sign-up");
    expect(write?.["caller"]).toBe("web");
    const refused = await call(t, "post", "/v1/sign-up", { caller: "moderation", body: {} });
    expect(refused.status).toBe(403);
    const last = JSON.parse(t.logs.at(-1) ?? "{}") as Record<string, unknown>;
    expect(last["caller"]).toBe("moderation");
  });
});
