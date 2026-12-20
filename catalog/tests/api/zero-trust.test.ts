import { describe, expect, it } from "vitest";
import { buildTestApp, call, createListing, makeTokens, signedIn, validListing } from "../helpers/test-app.js";

const id = "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e";

const endpoints: { method: "get" | "post" | "patch"; path: string; body?: unknown }[] = [
  { method: "get", path: "/v1/categories" },
  { method: "get", path: "/v1/listings" },
  { method: "get", path: `/v1/listings/${id}` },
  { method: "post", path: "/v1/listings", body: validListing },
  { method: "patch", path: `/v1/listings/${id}`, body: { title: "x" } },
  { method: "post", path: `/v1/listings/${id}/archive` },
  { method: "get", path: "/v1/sellers/abc/listings" },
  { method: "get", path: "/v1/me/listings" },
  { method: "get", path: "/v1/pictures" },
  { method: "patch", path: `/internal/v1/listings/${id}/status`, body: { status: "published" } },
  { method: "get", path: `/internal/v1/listings/${id}` },
];

describe("service tokens (NF-ZT-01 to NF-ZT-04)", () => {
  it("T-ZT-001: [catalog] a missing token is E_SERVICE_AUTH on every endpoint", async () => {
    const t = buildTestApp();
    for (const endpoint of endpoints) {
      const res = await call(t, endpoint.method, endpoint.path, { caller: null, body: endpoint.body });
      expect(res.status, endpoint.path).toBe(401);
      expect(res.body.error.code).toBe("E_SERVICE_AUTH");
    }
  });

  it("T-ZT-003: [catalog] a token of another link is E_SERVICE_AUTH", async () => {
    const t = buildTestApp();
    const other = makeTokens();
    for (const token of [other.web, other.moderation, "x".repeat(40), "short"]) {
      const res = await call(t, "get", "/v1/categories", { caller: null, token });
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("E_SERVICE_AUTH");
    }
    const prefix = await call(t, "get", "/v1/categories", { caller: null, token: t.tokens.web.slice(0, -1) });
    expect(prefix.status).toBe(401);
    const scheme = await call(t, "get", "/v1/categories", { caller: null }).set("Authorization", t.tokens.web);
    expect(scheme.status).toBe(401);
  });

  it("T-ZT-005: [catalog] a valid token on an endpoint outside its list is E_FORBIDDEN", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const made = await createListing(t, seller);
    for (const caller of ["community", "orders", "moderation"] as const) {
      for (const endpoint of endpoints.filter((e) => e.path.startsWith("/v1"))) {
        const res = await call(t, endpoint.method, endpoint.path.replace(id, made.id), { caller, cookie: seller.cookie, body: endpoint.body });
        expect(res.status, `${caller} ${endpoint.path}`).toBe(403);
        expect(res.body.error.code).toBe("E_FORBIDDEN");
      }
    }
    expect(t.store.rows).toHaveLength(1);
    expect(t.store.rows[0]).toMatchObject({ title: validListing.title, archived: false });
    const web = await call(t, "get", `/internal/v1/listings/${made.id}`, { caller: "web" });
    expect(web.status).toBe(403);
    expect((await call(t, "get", `/internal/v1/listings/${made.id}`, { caller: "orders" })).status).toBe(200);
  });

  it("T-ZT-006: [catalog] the moderation token may only set published or blocked and nothing changes otherwise", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const made = await createListing(t, seller);
    const before = JSON.stringify(t.store.rows);
    const attempts = [
      call(t, "patch", `/internal/v1/listings/${made.id}/status`, { caller: "moderation", body: { status: "held" } }),
      call(t, "patch", `/internal/v1/listings/${made.id}/status`, { caller: "moderation", body: { status: "pending" } }),
      call(t, "patch", `/internal/v1/listings/${made.id}/status`, { caller: "moderation", body: { status: "published", title: "Changed" } }),
      call(t, "patch", `/internal/v1/listings/${made.id}/status`, { caller: "moderation", body: { title: "Changed", priceCents: 100, sellerId: "u9" } }),
      call(t, "patch", `/v1/listings/${made.id}`, { caller: "moderation", cookie: seller.cookie, body: { title: "Changed" } }),
      call(t, "post", `/v1/listings/${made.id}/archive`, { caller: "moderation", cookie: seller.cookie }),
      call(t, "get", `/internal/v1/listings/${made.id}`, { caller: "moderation" }),
    ];
    for (const attempt of attempts) expect([400, 403]).toContain((await attempt).status);
    expect(JSON.stringify(t.store.rows)).toBe(before);
  });

  it("T-ZT-007: [catalog] an actor or owner field in a body is E_VALIDATION", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const made = await createListing(t, seller);
    for (const extra of [{ actor: "moderation" }, { actorId: "u1" }, { sellerId: "u2" }, { sellerName: "Boss" }, { status: "published" }]) {
      const create = await call(t, "post", "/v1/listings", { cookie: seller.cookie, body: { ...validListing, ...extra } });
      expect(create.status, JSON.stringify(extra)).toBe(400);
      expect(create.body.error.code).toBe("E_VALIDATION");
      const update = await call(t, "patch", `/v1/listings/${made.id}`, { cookie: seller.cookie, body: { title: "x", ...extra } });
      expect(update.status).toBe(400);
    }
    const status = await call(t, "patch", `/internal/v1/listings/${made.id}/status`, { caller: "moderation", body: { status: "blocked", actor: "web" } });
    expect(status.status).toBe(400);
    expect(t.store.rows).toHaveLength(1);
    expect(t.store.rows[0]).toMatchObject({ status: "published", sellerId: seller.userId });
  });

  it("T-ZT-008: [catalog] a write made with a service token is logged with the service name", async () => {
    const t = buildTestApp({ scorer: { score: async () => ({ status: "held", holdReason: "spam_model" }) } });
    const seller = signedIn(t, "seller");
    const made = await createListing(t, seller);
    const ok = await call(t, "patch", `/internal/v1/listings/${made.id}/status`, { caller: "moderation", body: { status: "published" } });
    expect(ok.status).toBe(200);
    const entries = t.logs.map((l) => JSON.parse(l) as Record<string, unknown>);
    const write = entries.find((e) => e["route"] === "/internal/v1/listings/:id/status");
    expect(write?.["caller"]).toBe("moderation");
    const refused = await call(t, "patch", `/internal/v1/listings/${made.id}/status`, { caller: "orders", body: { status: "blocked" } });
    expect(refused.status).toBe(403);
    const last = JSON.parse(t.logs.at(-1) ?? "{}") as Record<string, unknown>;
    expect(last["caller"]).toBe("orders");
  });
});
