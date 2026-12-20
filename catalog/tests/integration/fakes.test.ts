import { describe, expect, it } from "vitest";
import type { Scorer } from "../../src/domain/ports.js";
import { buildTestApp, call, createListing, signedIn, validListing } from "../helpers/test-app.js";
import { listingStoreSuite } from "../helpers/listing-store-suite.js";

listingStoreSuite("memory fake", async () => {
  const t = buildTestApp();
  return { harness: t, listings: t.store, close: async () => {} };
});

describe("health (NF-OBS-02)", () => {
  it("T-OBS-004: [catalog] health answers 503 when the database does not answer", async () => {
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

describe("a bad answer from the scorer keeps the listing held (NF-ZT-05)", () => {
  const bad: [string, unknown][] = [
    ["not an object", "published"],
    ["nothing", undefined],
    ["unknown status", { status: "maybe", holdReason: null }],
    ["pending is not a decision", { status: "pending", holdReason: null }],
    ["published with a reason", { status: "published", holdReason: "spam_model" }],
    ["held without a reason", { status: "held", holdReason: null }],
    ["extra field", { status: "published", holdReason: null, note: "x" }],
  ];

  it("T-ZT-010: [catalog] a scorer answer that fails its schema leaves the listing held with reason trust_unavailable", async () => {
    for (const [label, answer] of bad) {
      const scorer: Scorer = { score: async () => answer as never };
      const t = buildTestApp({ scorer });
      const seller = signedIn(t, "seller");
      const res = await call(t, "post", "/v1/listings", { cookie: seller.cookie, body: validListing });
      expect(res.status, label).toBe(201);
      expect(res.body, label).toMatchObject({ status: "held", holdReason: "trust_unavailable" });
      expect(t.store.rows[0], label).toMatchObject({ status: "held", holdReason: "trust_unavailable", queued: false });
      expect((await call(t, "get", `/v1/listings/${res.body.id}`)).status).toBe(404);
      expect((await call(t, "get", "/v1/listings?feed=home")).body.items, label).toEqual([]);
    }
  });

  it("T-ZT-010: [catalog] an edit whose scoring fails is held as well and a later edit is refused until moderation or the resend decides", async () => {
    let fail = false;
    const scorer: Scorer = { score: async () => (fail ? Promise.reject(new Error("down")) : { status: "published", holdReason: null }) };
    const t = buildTestApp({ scorer });
    const seller = signedIn(t, "seller");
    const made = await createListing(t, seller);
    fail = true;
    const held = await call(t, "patch", `/v1/listings/${made.id}`, { cookie: seller.cookie, body: { title: "Edited" } });
    expect(held.body).toMatchObject({ status: "held", holdReason: "trust_unavailable" });
    expect((await call(t, "get", "/v1/listings?feed=home")).body.items).toEqual([]);
    fail = false;
    const again = await call(t, "patch", `/v1/listings/${made.id}`, { cookie: seller.cookie, body: { title: "Edited again" } });
    expect(again.status).toBe(409);
    expect(t.store.rows[0]).toMatchObject({ status: "held", holdReason: "trust_unavailable", title: "Edited" });
  });
});
