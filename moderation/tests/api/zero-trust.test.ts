import { describe, expect, it } from "vitest";
import { buildTestApp, call, decisionPath, itemBody, makeTokens, signedIn, submit } from "../helpers/test-app.js";

const id = "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e";

const endpoints: { method: "get" | "post"; path: string; body?: unknown }[] = [
  { method: "post", path: "/internal/v1/queue", body: itemBody(1) },
  { method: "get", path: "/v1/queue" },
  { method: "get", path: `/v1/queue/${id}` },
  { method: "post", path: decisionPath(id), body: { decision: "approve" } },
  { method: "get", path: "/v1/audit" },
];

describe("service tokens (NF-ZT-01 to NF-ZT-04)", () => {
  it("T-ZT-001: [moderation] a missing token is E_SERVICE_AUTH on every endpoint", async () => {
    const t = buildTestApp();
    for (const endpoint of endpoints) {
      const res = await call(t, endpoint.method, endpoint.path, { caller: null, body: endpoint.body });
      expect(res.status, endpoint.path).toBe(401);
      expect(res.body.error.code).toBe("E_SERVICE_AUTH");
    }
  });

  it("T-ZT-003: [moderation] a token of another link is E_SERVICE_AUTH", async () => {
    const t = buildTestApp();
    const other = makeTokens();
    for (const token of [other.web, other.catalog, "x".repeat(40), "short"]) {
      const res = await call(t, "get", "/v1/queue", { caller: null, token });
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("E_SERVICE_AUTH");
    }
    const prefix = await call(t, "get", "/v1/queue", { caller: null, token: t.tokens.web.slice(0, -1) });
    expect(prefix.status).toBe(401);
    const scheme = await call(t, "get", "/v1/queue", { caller: null }).set("Authorization", t.tokens.web);
    expect(scheme.status).toBe(401);
  });

  it("T-ZT-005: [moderation] a valid token on an endpoint outside its list is E_FORBIDDEN", async () => {
    const t = buildTestApp();
    const moderator = signedIn(t);
    const item = await submit(t, "catalog", itemBody(1));
    const before = JSON.stringify(t.store.rows) + JSON.stringify(t.store.audit);
    for (const caller of ["catalog", "community", "orders"] as const) {
      for (const endpoint of endpoints.filter((e) => e.path.startsWith("/v1"))) {
        const res = await call(t, endpoint.method, endpoint.path, { caller, cookie: moderator.cookie, body: endpoint.body });
        expect(res.status, `${caller} ${endpoint.path}`).toBe(403);
        expect(res.body.error.code).toBe("E_FORBIDDEN");
      }
      const decide = await call(t, "post", decisionPath(item.id), { caller, cookie: moderator.cookie, body: { decision: "approve" } });
      expect(decide.status).toBe(403);
      expect(decide.body.error.code).toBe("E_FORBIDDEN");
    }
    const web = await call(t, "post", "/internal/v1/queue", { caller: "web", body: itemBody(2) });
    expect(web.status).toBe(403);
    expect(JSON.stringify(t.store.rows) + JSON.stringify(t.store.audit)).toBe(before);
    expect(t.owners.calls).toHaveLength(0);
  });

  it("T-ZT-006: [moderation] an owner token can only post queue items and cannot decide, read or change one", async () => {
    const t = buildTestApp();
    const moderator = signedIn(t);
    const item = await submit(t, "catalog", itemBody(1));
    const before = JSON.stringify(t.store.rows);
    const attempts = [
      call(t, "post", "/internal/v1/queue", { caller: "catalog", body: { ...itemBody(1), status: "blocked", priority: "low" } }),
      call(t, "post", decisionPath(item.id), { caller: "catalog", cookie: moderator.cookie, body: { decision: "approve" } }),
      call(t, "get", `/v1/queue/${item.id}`, { caller: "catalog", cookie: moderator.cookie }),
      call(t, "get", "/v1/audit", { caller: "community", cookie: moderator.cookie }),
    ];
    const statuses = (await Promise.all(attempts)).map((r) => r.status);
    expect(statuses).toEqual([200, 403, 403, 403]);
    expect(JSON.stringify(t.store.rows)).toBe(before);
    expect(t.owners.calls).toHaveLength(0);
  });

  it("T-ZT-007: [moderation] an actor or owner field in a body is E_VALIDATION", async () => {
    const t = buildTestApp();
    const moderator = signedIn(t);
    const item = await submit(t, "catalog", itemBody(1));
    for (const extra of [{ actor: "moderation" }, { actorId: "u1" }, { decidedBy: "u2" }, { status: "approved" }, { sourceService: "catalog", actor: "x" }]) {
      const res = await call(t, "post", decisionPath(item.id), { cookie: moderator.cookie, body: { decision: "approve", ...extra } });
      expect(res.status, JSON.stringify(extra)).toBe(400);
      expect(res.body.error.code).toBe("E_VALIDATION");
    }
    for (const extra of [{ actor: "mallory" }, { decidedBy: "u2" }, { id: id }, { statusOpen: "approved" }]) {
      const res = await call(t, "post", "/internal/v1/queue", { caller: "catalog", body: { ...itemBody(2), ...extra } });
      expect(res.status, JSON.stringify(extra)).toBe(400);
    }
    expect(t.store.rows).toHaveLength(1);
    expect(t.store.rows[0]).toMatchObject({ status: "open", decidedBy: null });
  });

  it("T-ZT-008: [moderation] a write made with a service token is logged with the service name", async () => {
    const t = buildTestApp();
    await call(t, "post", "/internal/v1/queue", { caller: "community", body: itemBody(1, { sourceType: "review" }) });
    const entries = t.logs.map((l) => JSON.parse(l) as Record<string, unknown>);
    const write = entries.find((e) => e["route"] === "/internal/v1/queue");
    expect(write?.["caller"]).toBe("community");
    const refused = await call(t, "post", "/internal/v1/queue", { caller: "web", body: itemBody(2) });
    expect(refused.status).toBe(403);
    const last = JSON.parse(t.logs.at(-1) ?? "{}") as Record<string, unknown>;
    expect(last["caller"]).toBe("web");
  });
});
