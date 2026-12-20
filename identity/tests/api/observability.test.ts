import { describe, expect, it } from "vitest";
import { buildTestApp, call, goodPassword, uniqueEmail } from "../helpers/test-app.js";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe("request ids and health (NF-OBS-01 to NF-OBS-03)", () => {
  it("T-OBS-001: [identity] a valid request id is echoed", async () => {
    const t = buildTestApp();
    const id = "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e";
    const ok = await call(t, "get", "/health", { caller: null, requestId: id });
    expect(ok.headers["x-request-id"]).toBe(id);
    const refused = await call(t, "post", "/internal/v1/session/resolve", { caller: null, requestId: id, body: { cookie: "" } });
    expect(refused.headers["x-request-id"]).toBe(id);
    expect(refused.body.error.requestId).toBe(id);
  });

  it("T-OBS-002: [identity] a missing or invalid request id is replaced by a new UUID", async () => {
    const t = buildTestApp();
    const missing = await call(t, "post", "/internal/v1/session/resolve", { caller: null, body: { cookie: "" } });
    expect(missing.headers["x-request-id"]).toMatch(uuid);
    expect(missing.body.error.requestId).toBe(missing.headers["x-request-id"]);
    const bad = await call(t, "post", "/internal/v1/session/resolve", { caller: null, requestId: "not a uuid <script>", body: { cookie: "" } });
    expect(bad.headers["x-request-id"]).toMatch(uuid);
    expect(bad.body.error.requestId).toMatch(uuid);
  });

  it("T-OBS-003: [identity] health is open and says only status ok", async () => {
    const t = buildTestApp();
    const res = await call(t, "get", "/health", { caller: null });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });

  it("T-OBS-005: [identity] canary text is not logged", async () => {
    const t = buildTestApp();
    const canary = "CANARY-7f3a9d";
    await call(t, "post", "/v1/sign-up", { body: { name: `${canary}-name`, email: `${canary}@example.test`, password: `${canary}-password-long` } });
    await call(t, "post", "/v1/sign-in", { body: { email: `${canary}@example.test`, password: `${canary}-wrong-password` }, ip: "10.9.9.9" });
    await call(t, "post", "/v1/sign-up", { body: { name: canary, email: uniqueEmail(), password: goodPassword, extra: canary } });
    await call(t, "get", `/internal/v1/users/${canary}`, { caller: "catalog" });
    await call(t, "get", `/internal/v1/users/lookup?email=${canary}%40example.test`, { caller: "orders" });
    await call(t, "post", "/internal/v1/session/resolve", { caller: "catalog", body: { cookie: `x=${canary}` } });
    await call(t, "post", "/v1/sign-in", { caller: null, token: canary.padEnd(40, "x"), body: {} });
    expect(t.logs.length).toBeGreaterThan(5);
    for (const line of t.logs) expect(line).not.toContain(canary);
    for (const line of t.logs) expect(line).not.toContain(t.tokens.web);
  });
});
