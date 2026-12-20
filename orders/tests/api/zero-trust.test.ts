import { describe, expect, it } from "vitest";
import { buildTestApp, call, listingOf, makeTokens, orderBody, placeOrder, signedIn } from "../helpers/test-app.js";

const id = "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e";

const endpoints: { method: "get" | "post" | "patch"; path: string; body?: unknown }[] = [
  { method: "post", path: "/v1/orders", body: orderBody([{ listingId: id }]) },
  { method: "get", path: "/v1/orders" },
  { method: "get", path: `/v1/orders/${id}` },
  { method: "get", path: "/v1/seller/orders" },
  { method: "get", path: `/internal/v1/eligibility?buyerId=u1&listingId=${id}` },
  { method: "patch", path: `/internal/v1/orders/${id}/status`, body: { status: "published" } },
];

describe("service tokens (NF-ZT-01 to NF-ZT-04)", () => {
  it("T-ZT-001: [orders] a missing token is E_SERVICE_AUTH on every endpoint", async () => {
    const t = buildTestApp();
    for (const endpoint of endpoints) {
      const res = await call(t, endpoint.method, endpoint.path, { caller: null, body: endpoint.body });
      expect(res.status, endpoint.path).toBe(401);
      expect(res.body.error.code).toBe("E_SERVICE_AUTH");
    }
  });

  it("T-ZT-003: [orders] a token of another link is E_SERVICE_AUTH", async () => {
    const t = buildTestApp();
    const other = makeTokens();
    for (const token of [other.web, other.moderation, "x".repeat(40), "short"]) {
      const res = await call(t, "get", "/v1/orders", { caller: null, token });
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("E_SERVICE_AUTH");
    }
    const prefix = await call(t, "get", "/v1/orders", { caller: null, token: t.tokens.web.slice(0, -1) });
    expect(prefix.status).toBe(401);
    const scheme = await call(t, "get", "/v1/orders", { caller: null }).set("Authorization", t.tokens.web);
    expect(scheme.status).toBe(401);
  });

  it("T-ZT-005: [orders] a valid token on an endpoint outside its list is E_FORBIDDEN", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    const made = await placeOrder(t, buyer, [mug]);
    for (const caller of ["community", "moderation"] as const) {
      for (const endpoint of endpoints.filter((e) => e.path.startsWith("/v1"))) {
        const res = await call(t, endpoint.method, endpoint.path.replace(id, made.id), { caller, cookie: buyer.cookie, body: endpoint.method === "post" ? orderBody([mug]) : endpoint.body });
        expect(res.status, `${caller} ${endpoint.path}`).toBe(403);
        expect(res.body.error.code).toBe("E_FORBIDDEN");
      }
    }
    expect(t.store.rows).toHaveLength(1);
    const web = await call(t, "get", `/internal/v1/eligibility?buyerId=${buyer.userId}&listingId=${mug.id}`, { caller: "web" });
    expect(web.status).toBe(403);
    const status = await call(t, "patch", `/internal/v1/orders/${made.id}/status`, { caller: "web", body: { status: "blocked" } });
    expect(status.status).toBe(403);
    const community = await call(t, "patch", `/internal/v1/orders/${made.id}/status`, { caller: "community", body: { status: "blocked" } });
    expect(community.status).toBe(403);
    expect(t.store.rows[0]?.status).toBe("published");
  });

  it("T-ZT-006: [orders] the moderation token may only set published or blocked and nothing changes otherwise", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const made = await placeOrder(t, buyer, [listingOf(t, seller)]);
    const before = JSON.stringify(t.store.rows);
    const attempts = [
      call(t, "patch", `/internal/v1/orders/${made.id}/status`, { caller: "moderation", body: { status: "held" } }),
      call(t, "patch", `/internal/v1/orders/${made.id}/status`, { caller: "moderation", body: { status: "pending" } }),
      call(t, "patch", `/internal/v1/orders/${made.id}/status`, { caller: "moderation", body: { status: "blocked", totalCents: 1 } }),
      call(t, "patch", `/internal/v1/orders/${made.id}/status`, { caller: "moderation", body: { totalCents: 1, buyerId: "u9", address: { name: "x" } } }),
      call(t, "post", "/v1/orders", { caller: "moderation", cookie: buyer.cookie, body: orderBody([listingOf(t, seller)]) }),
      call(t, "get", `/v1/orders/${made.id}`, { caller: "moderation", cookie: buyer.cookie }),
      call(t, "get", `/internal/v1/eligibility?buyerId=${buyer.userId}&listingId=${id}`, { caller: "moderation" }),
    ];
    for (const attempt of attempts) expect([400, 403]).toContain((await attempt).status);
    expect(JSON.stringify(t.store.rows)).toBe(before);
  });

  it("T-ZT-007: [orders] an actor or owner field in a body is E_VALIDATION", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    for (const extra of [{ actor: "moderation" }, { actorId: "u1" }, { buyerId: "u2" }, { buyerName: "Boss" }, { sellerId: "u3" }]) {
      const res = await call(t, "post", "/v1/orders", { cookie: buyer.cookie, body: orderBody([mug], extra) });
      expect(res.status, JSON.stringify(extra)).toBe(400);
      expect(res.body.error.code).toBe("E_VALIDATION");
    }
    const made = await placeOrder(t, buyer, [mug]);
    const status = await call(t, "patch", `/internal/v1/orders/${made.id}/status`, { caller: "moderation", body: { status: "blocked", actor: "web" } });
    expect(status.status).toBe(400);
    expect(t.store.rows).toHaveLength(1);
    expect(t.store.rows[0]).toMatchObject({ status: "published", buyerId: buyer.userId });
  });

  it("T-ZT-008: [orders] a write made with a service token is logged with the service name", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const made = await placeOrder(t, buyer, [listingOf(t, seller)]);
    const ok = await call(t, "patch", `/internal/v1/orders/${made.id}/status`, { caller: "moderation", body: { status: "blocked" } });
    expect(ok.status).toBe(200);
    const entries = t.logs.map((l) => JSON.parse(l) as Record<string, unknown>);
    const write = entries.find((e) => e["route"] === "/internal/v1/orders/:id/status");
    expect(write?.["caller"]).toBe("moderation");
    const refused = await call(t, "patch", `/internal/v1/orders/${made.id}/status`, { caller: "community", body: { status: "published" } });
    expect(refused.status).toBe(403);
    const last = JSON.parse(t.logs.at(-1) ?? "{}") as Record<string, unknown>;
    expect(last["caller"]).toBe("community");
  });
});
