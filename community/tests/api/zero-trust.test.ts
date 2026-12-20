import { describe, expect, it } from "vitest";
import { buildTestApp, call, listingOf, makeTokens, sendMessage, signedIn, threadPath } from "../helpers/test-app.js";

const id = "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e";

const endpoints: { method: "get" | "post" | "patch"; path: string; body?: unknown }[] = [
  { method: "post", path: "/v1/messages", body: { listingId: id, body: "Hello" } },
  { method: "get", path: "/v1/inbox" },
  { method: "get", path: threadPath(id, "u1") },
  { method: "patch", path: `/internal/v1/messages/${id}/status`, body: { status: "published" } },
  { method: "patch", path: `/internal/v1/reviews/${id}/status`, body: { status: "published" } },
];

describe("service tokens (NF-ZT-01 to NF-ZT-04)", () => {
  it("T-ZT-001: [community] a missing token is E_SERVICE_AUTH on every endpoint", async () => {
    const t = buildTestApp();
    for (const endpoint of endpoints) {
      const res = await call(t, endpoint.method, endpoint.path, { caller: null, body: endpoint.body });
      expect(res.status, endpoint.path).toBe(401);
      expect(res.body.error.code).toBe("E_SERVICE_AUTH");
    }
  });

  it("T-ZT-003: [community] a token of another link is E_SERVICE_AUTH", async () => {
    const t = buildTestApp();
    const other = makeTokens();
    for (const token of [other.web, other.moderation, "x".repeat(40), "short"]) {
      const res = await call(t, "get", "/v1/inbox", { caller: null, token });
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("E_SERVICE_AUTH");
    }
    const prefix = await call(t, "get", "/v1/inbox", { caller: null, token: t.tokens.web.slice(0, -1) });
    expect(prefix.status).toBe(401);
    const scheme = await call(t, "get", "/v1/inbox", { caller: null }).set("Authorization", t.tokens.web);
    expect(scheme.status).toBe(401);
  });

  it("T-ZT-005: [community] a valid token on an endpoint outside its list is E_FORBIDDEN", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    const sent = await sendMessage(t, buyer, mug);
    const before = JSON.stringify(t.store.rows);
    const userPaths = endpoints.filter((e) => e.path.startsWith("/v1"));
    const body = { listingId: mug.id, body: "Hello" };
    for (const endpoint of userPaths) {
      const res = await call(t, endpoint.method, endpoint.path, { caller: "moderation", cookie: buyer.cookie, body: endpoint.method === "post" ? body : endpoint.body });
      expect(res.status, `moderation ${endpoint.path}`).toBe(403);
      expect(res.body.error.code).toBe("E_FORBIDDEN");
    }
    for (const path of [`/internal/v1/messages/${sent.id}/status`, `/internal/v1/reviews/${id}/status`]) {
      const res = await call(t, "patch", path, { caller: "web", body: { status: "blocked" } });
      expect(res.status, path).toBe(403);
    }
    expect(JSON.stringify(t.store.rows)).toBe(before);
  });

  it("T-ZT-006: [community] the moderation token may only set published or blocked and nothing changes otherwise", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    const sent = await sendMessage(t, buyer, mug);
    const before = JSON.stringify(t.store.rows);
    const path = `/internal/v1/messages/${sent.id}/status`;
    const attempts = [
      call(t, "patch", path, { caller: "moderation", body: { status: "held" } }),
      call(t, "patch", path, { caller: "moderation", body: { status: "pending" } }),
      call(t, "patch", path, { caller: "moderation", body: { status: "blocked", body: "edited" } }),
      call(t, "patch", path, { caller: "moderation", body: { body: "edited", senderId: "u9", buyerId: "u9" } }),
      call(t, "post", "/v1/messages", { caller: "moderation", cookie: buyer.cookie, body: { listingId: mug.id, body: "Hello" } }),
      call(t, "get", threadPath(mug.id, buyer.userId), { caller: "moderation", cookie: buyer.cookie }),
      call(t, "get", "/v1/inbox", { caller: "moderation", cookie: buyer.cookie }),
    ];
    for (const attempt of attempts) expect([400, 403]).toContain((await attempt).status);
    expect(JSON.stringify(t.store.rows)).toBe(before);
  });

  it("T-ZT-007: [community] an actor or owner field in a body is E_VALIDATION", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const mug = listingOf(t, seller);
    for (const extra of [{ actor: "moderation" }, { actorId: "u1" }, { senderId: "u2" }, { sellerId: "u3" }, { status: "published" }, { authorName: "Boss" }]) {
      const res = await call(t, "post", "/v1/messages", { cookie: buyer.cookie, body: { listingId: mug.id, body: "Hello", ...extra } });
      expect(res.status, JSON.stringify(extra)).toBe(400);
      expect(res.body.error.code).toBe("E_VALIDATION");
    }
    const sent = await sendMessage(t, buyer, mug);
    const status = await call(t, "patch", `/internal/v1/messages/${sent.id}/status`, { caller: "moderation", body: { status: "blocked", actor: "web" } });
    expect(status.status).toBe(400);
    expect(t.store.rows).toHaveLength(1);
    expect(t.store.rows[0]).toMatchObject({ status: "published", senderId: buyer.userId, sellerId: seller.userId });
  });

  it("T-ZT-008: [community] a write made with a service token is logged with the service name", async () => {
    const t = buildTestApp();
    const seller = signedIn(t, "seller");
    const buyer = signedIn(t, "buyer");
    const sent = await sendMessage(t, buyer, listingOf(t, seller));
    const ok = await call(t, "patch", `/internal/v1/messages/${sent.id}/status`, { caller: "moderation", body: { status: "blocked" } });
    expect(ok.status).toBe(200);
    const entries = t.logs.map((l) => JSON.parse(l) as Record<string, unknown>);
    const write = entries.find((e) => e["route"] === "/internal/v1/messages/:id/status");
    expect(write?.["caller"]).toBe("moderation");
    const refused = await call(t, "patch", `/internal/v1/messages/${sent.id}/status`, { caller: "web", body: { status: "published" } });
    expect(refused.status).toBe(403);
    const last = JSON.parse(t.logs.at(-1) ?? "{}") as Record<string, unknown>;
    expect(last["caller"]).toBe("web");
  });
});
