import { describe, expect, it } from "vitest";
import { buildTestApp, call, listingOf, sendMessage, signedIn, threadPath } from "../helpers/test-app.js";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe("request ids and health (NF-OBS-01 to NF-OBS-03)", () => {
  it("T-OBS-001: [community] a valid request id is echoed", async () => {
    const t = buildTestApp();
    const id = "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e";
    const ok = await call(t, "get", "/health", { caller: null, requestId: id });
    expect(ok.headers["x-request-id"]).toBe(id);
    const refused = await call(t, "get", "/v1/inbox", { caller: null, requestId: id });
    expect(refused.headers["x-request-id"]).toBe(id);
    expect(refused.body.error.requestId).toBe(id);
  });

  it("T-OBS-002: [community] a missing or invalid request id is replaced by a new UUID", async () => {
    const t = buildTestApp();
    const missing = await call(t, "get", "/v1/inbox", { caller: null });
    expect(missing.headers["x-request-id"]).toMatch(uuid);
    expect(missing.body.error.requestId).toBe(missing.headers["x-request-id"]);
    const bad = await call(t, "get", "/v1/inbox", { caller: null, requestId: "not a uuid <script>" });
    expect(bad.headers["x-request-id"]).toMatch(uuid);
    expect(bad.body.error.requestId).toMatch(uuid);
  });

  it("T-OBS-003: [community] health is open and says only status ok", async () => {
    const t = buildTestApp();
    const res = await call(t, "get", "/health", { caller: null });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });

  it("T-OBS-005: [community] canary text is not logged", async () => {
    const t = buildTestApp();
    const canary = "CANARY-7f3a9d";
    const seller = signedIn(t, "seller", `${canary}-seller`);
    const buyer = signedIn(t, "buyer", `${canary}-buyer`);
    const mug = listingOf(t, seller, { title: `${canary} title` });
    const sent = await sendMessage(t, buyer, mug, `${canary} message text`);
    await call(t, "get", threadPath(mug.id, canary), { cookie: buyer.cookie });
    await call(t, "get", threadPath(mug.id, buyer.userId), { cookie: `x=${canary}` });
    await call(t, "get", `/v1/inbox?page=${canary}`, { cookie: buyer.cookie });
    await call(t, "get", "/v1/inbox", { cookie: seller.cookie });
    await call(t, "post", "/v1/messages", { cookie: buyer.cookie, body: { listingId: mug.id, body: `${canary} text`, buyerId: canary, admin: canary } });
    await call(t, "post", "/v1/messages", { cookie: buyer.cookie, rawBody: `{"body":"${canary}` });
    await call(t, "patch", `/internal/v1/messages/${sent.id}/status`, { caller: "moderation", body: { status: canary } });
    await call(t, "get", "/v1/inbox", { caller: null, token: canary.padEnd(40, "x") });
    expect(t.logs.length).toBeGreaterThan(7);
    for (const line of t.logs) expect(line).not.toContain(canary);
    for (const line of t.logs) expect(line).not.toContain(t.tokens.web);
    for (const line of t.logs) expect(line).not.toContain(buyer.cookie);
  });
});
