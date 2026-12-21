import { describe, expect, it } from "vitest";
import { buildTestApp, call, decisionPath, itemBody, signedIn, submit } from "../helpers/test-app.js";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe("request ids and health (NF-OBS-01 to NF-OBS-03)", () => {
  it("T-OBS-001: [moderation] a valid request id is echoed", async () => {
    const t = buildTestApp();
    const id = "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e";
    const ok = await call(t, "get", "/health", { caller: null, requestId: id });
    expect(ok.headers["x-request-id"]).toBe(id);
    const refused = await call(t, "get", "/v1/queue", { caller: null, requestId: id });
    expect(refused.headers["x-request-id"]).toBe(id);
    expect(refused.body.error.requestId).toBe(id);
  });

  it("T-OBS-002: [moderation] a missing or invalid request id is replaced by a new UUID", async () => {
    const t = buildTestApp();
    const missing = await call(t, "get", "/v1/queue", { caller: null });
    expect(missing.headers["x-request-id"]).toMatch(uuid);
    expect(missing.body.error.requestId).toBe(missing.headers["x-request-id"]);
    const bad = await call(t, "get", "/v1/queue", { caller: null, requestId: "not a uuid <script>" });
    expect(bad.headers["x-request-id"]).toMatch(uuid);
    expect(bad.body.error.requestId).toMatch(uuid);
  });

  it("T-OBS-003: [moderation] health is open and says only status ok", async () => {
    const t = buildTestApp();
    const res = await call(t, "get", "/health", { caller: null });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });

  it("T-OBS-005: [moderation] canary text is not logged", async () => {
    const t = buildTestApp();
    const canary = "CANARY-7f3a9d";
    const moderator = signedIn(t, "moderator", `${canary}-moderator`);
    const item = await submit(t, "catalog", itemBody(1, { text: `${canary} held text`, reason: "spam_model" }));
    await call(t, "get", "/v1/queue", { cookie: moderator.cookie });
    await call(t, "get", `/v1/queue/${item.id}`, { cookie: `x=${canary}` });
    await call(t, "get", `/v1/queue?page=${canary}`, { cookie: moderator.cookie });
    await call(t, "get", "/v1/audit", { cookie: moderator.cookie });
    await call(t, "post", decisionPath(item.id), { cookie: moderator.cookie, body: { decision: "approve", note: `${canary} note`, admin: canary } });
    await call(t, "post", decisionPath(item.id), { cookie: moderator.cookie, rawBody: `{"note":"${canary}` });
    await call(t, "post", "/internal/v1/queue", { caller: "catalog", body: { ...itemBody(2), text: `${canary} second`, actor: canary } });
    await call(t, "post", decisionPath(item.id), { cookie: moderator.cookie, body: { decision: "approve", note: `${canary} note` } });
    await call(t, "get", "/v1/queue", { caller: null, token: canary.padEnd(40, "x") });
    expect(t.logs.length).toBeGreaterThan(8);
    for (const line of t.logs) expect(line).not.toContain(canary);
    for (const line of t.logs) expect(line).not.toContain(t.tokens.web);
    for (const line of t.logs) expect(line).not.toContain(moderator.cookie);
  });
});
