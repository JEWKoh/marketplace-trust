import { describe, expect, it } from "vitest";
import { errorBodySchema } from "../../../contracts/errors";
import { reviewSchema } from "../../src/shared/lib/community-fields";
import { fakeListings, fakeSessionCookie } from "../../src/shared/lib/fake-catalog-data";
import { FakeMarketplaceClient } from "../../src/shared/lib/fake-marketplace-client";
import { createReviewRoutes } from "../../src/server/review-routes";

const webOrigin = "http://web.invalid:3000";
const cookie = fakeSessionCookie("u-buyer-1");
const mug = fakeListings[0]!;
const address = { name: "Bea Buyer", line1: "12 Demo Street", city: "Sampletown", postcode: "10115", country: "Demo Land" };

function send(payload: unknown, headers: Record<string, string> = { cookie }, origin: string | null = webOrigin): Request {
  const all = new Headers({ "content-type": "application/json", ...headers });
  if (origin !== null) all.set("origin", origin);
  return new Request(`${webOrigin}/api/reviews`, { method: "POST", headers: all, body: typeof payload === "string" ? payload : JSON.stringify(payload) });
}

async function clientWithOrder(options: ConstructorParameters<typeof FakeMarketplaceClient>[0] = {}) {
  const client = new FakeMarketplaceClient(options);
  await client.placeOrder(cookie, { lines: [{ listingId: mug.id, quantity: 1 }], address, payment: { method: "demo" } });
  return client;
}

describe("review route handler (F-WEB-18, NF-SEC-06)", () => {
  it("T-WEB-042 a valid review returns 201 with the review and its status", async () => {
    const response = await createReviewRoutes({ client: await clientWithOrder(), webOrigin }).send(send({ listingId: mug.id, stars: 4, body: "Good mug" }));
    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const review = reviewSchema.parse(await response.json());
    expect(review).toMatchObject({ stars: 4, body: "Good mug", status: "published" });
  });

  it("NF-SEC-06 a foreign or missing Origin is refused before anything is called", async () => {
    const client = await clientWithOrder();
    const before = client.calls.length;
    const routes = createReviewRoutes({ client, webOrigin });
    for (const origin of ["http://evil.invalid", null]) {
      const response = await routes.send(send({ listingId: mug.id, stars: 4, body: "Good" }, { cookie }, origin));
      expect(response.status).toBe(403);
      expect(errorBodySchema.parse(await response.json()).error.code).toBe("E_ORIGIN");
    }
    expect(client.calls.length).toBe(before);
  });

  it("F-WEB-18 a request without a cookie is E_UNAUTHENTICATED and nothing is called", async () => {
    const client = new FakeMarketplaceClient();
    const response = await createReviewRoutes({ client, webOrigin }).send(send({ listingId: mug.id, stars: 4, body: "Good" }, {}));
    expect(response.status).toBe(401);
    expect(client.calls).toEqual([]);
  });

  it("NF-SEC-01 an unknown field, bad stars, an empty or long body and bad JSON are E_VALIDATION", async () => {
    const client = new FakeMarketplaceClient();
    const routes = createReviewRoutes({ client, webOrigin });
    const bad: unknown[] = [
      { listingId: mug.id, stars: 4, body: "Good", authorName: "Someone else" },
      { listingId: mug.id, stars: 0, body: "Good" },
      { listingId: mug.id, stars: 6, body: "Good" },
      { listingId: mug.id, stars: 2.5, body: "Good" },
      { listingId: mug.id, stars: "4", body: "Good" },
      { listingId: mug.id, stars: 4, body: "" },
      { listingId: mug.id, stars: 4, body: "a".repeat(1001) },
      { listingId: "not-a-uuid", stars: 4, body: "Good" },
      "{not json",
    ];
    for (const payload of bad) {
      const response = await routes.send(send(payload));
      expect(response.status, JSON.stringify(payload)).toBe(400);
      expect(errorBodySchema.parse(await response.json()).error.code).toBe("E_VALIDATION");
    }
    expect(client.calls).toEqual([]);
  });

  it("F-WEB-18 a refusal of community is passed on with its safe message", async () => {
    const response = await createReviewRoutes({ client: new FakeMarketplaceClient(), webOrigin }).send(send({ listingId: mug.id, stars: 4, body: "Good" }));
    expect(response.status).toBe(403);
    expect(errorBodySchema.parse(await response.json()).error.code).toBe("E_FORBIDDEN");
  });

  it("F-WEB-18 an unavailable community is E_UPSTREAM with fixed text", async () => {
    const response = await createReviewRoutes({ client: new FakeMarketplaceClient({ unavailable: ["community"] }), webOrigin }).send(send({ listingId: mug.id, stars: 4, body: "Good" }));
    expect(response.status).toBe(503);
    expect(errorBodySchema.parse(await response.json()).error.message).toBe("Reviews are not available right now. Try again later.");
  });
});
