import { describe, expect, it } from "vitest";
import { buildTestApp, call } from "../helpers/test-app.js";
import { userStoreSuite } from "../helpers/user-store-suite.js";

userStoreSuite("memory fake", async () => ({ harness: buildTestApp(), close: async () => {} }));

describe("health (NF-OBS-02)", () => {
  it("T-OBS-004: [identity] health answers 503 when the database does not answer", async () => {
    const t = buildTestApp({
      checkDatabase: async () => {
        throw new Error("connection refused at 127.0.0.1:5432 password=hunter2");
      },
    });
    const res = await call(t, "get", "/health", { caller: null });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("E_UPSTREAM");
    expect(JSON.stringify(res.body)).not.toMatch(/hunter2|127\.0\.0\.1|refused/);
    expect(t.logs.join("\n")).not.toMatch(/hunter2|127\.0\.0\.1|refused/);
  });
});
