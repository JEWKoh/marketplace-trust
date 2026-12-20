import { describe, expect, it } from "vitest";
import { buildTestApp, call, createListing, signedIn, validListing } from "../helpers/test-app.js";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe("request ids and health (NF-OBS-01 to NF-OBS-03)", () => {
  it("T-OBS-001: [catalog] a valid request id is echoed", async () => {
    const t = buildTestApp();
    const id = "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e";
    const ok = await call(t, "get", "/health", { caller: null, requestId: id });
    expect(ok.headers["x-request-id"]).toBe(id);
    const refused = await call(t, "get", "/v1/categories", { caller: null, requestId: id });
    expect(refused.headers["x-request-id"]).toBe(id);
    expect(refused.body.error.requestId).toBe(id);
  });

  it("T-OBS-002: [catalog] a missing or invalid request id is replaced by a new UUID", async () => {
    const t = buildTestApp();
    const missing = await call(t, "get", "/v1/categories", { caller: null });
    expect(missing.headers["x-request-id"]).toMatch(uuid);
    expect(missing.body.error.requestId).toBe(missing.headers["x-request-id"]);
    const bad = await call(t, "get", "/v1/categories", { caller: null, requestId: "not a uuid <script>" });
    expect(bad.headers["x-request-id"]).toMatch(uuid);
    expect(bad.body.error.requestId).toMatch(uuid);
  });

  it("T-OBS-003: [catalog] health is open and says only status ok", async () => {
    const t = buildTestApp();
    const res = await call(t, "get", "/health", { caller: null });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });

  it("T-OBS-005: [catalog] canary text is not logged", async () => {
    const t = buildTestApp();
    const canary = "CANARY-7f3a9d";
    const seller = signedIn(t, "seller", `${canary}-name`);
    const made = await createListing(t, seller, { title: `${canary} title`, description: `${canary} description` });
    await call(t, "get", `/v1/listings?q=${canary}&category=${canary}`);
    await call(t, "get", `/v1/listings/${made.id}`, { cookie: `x=${canary}` });
    await call(t, "get", `/v1/sellers/${canary}/listings`);
    await call(t, "post", "/v1/listings", { cookie: seller.cookie, body: { ...validListing, title: canary, sellerId: canary } });
    await call(t, "patch", `/v1/listings/${made.id}`, { cookie: seller.cookie, body: { description: `${canary} edited` } });
    await call(t, "get", `/internal/v1/listings/${canary}`, { caller: "orders" });
    await call(t, "get", "/v1/categories", { caller: null, token: canary.padEnd(40, "x") });
    expect(t.logs.length).toBeGreaterThan(6);
    for (const line of t.logs) expect(line).not.toContain(canary);
    for (const line of t.logs) expect(line).not.toContain(t.tokens.web);
    for (const line of t.logs) expect(line).not.toContain(seller.cookie);
  });
});
