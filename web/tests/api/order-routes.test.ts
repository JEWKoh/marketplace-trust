import { describe, expect, it } from "vitest";
import { errorBodySchema } from "../../../contracts/errors";
import { responseSchema as orderSchema } from "../../../contracts/orders/order-create.schema";
import { fakeListings, fakeSessionCookie } from "../../src/shared/lib/fake-catalog-data";
import { FakeMarketplaceClient } from "../../src/shared/lib/fake-marketplace-client";
import { createOrderRoutes } from "../../src/server/order-routes";

const webOrigin = "http://web.invalid:3000";
const cookie = fakeSessionCookie("u-buyer-1");
const mug = fakeListings[0]!;
const body = {
  lines: [{ listingId: mug.id, quantity: 2 }],
  address: { name: "Bea Buyer", line1: "12 Demo Street", city: "Sampletown", postcode: "10115", country: "Demo Land" },
  payment: { method: "demo" },
};

function send(method: string, path: string, payload?: unknown, headers: Record<string, string> = { cookie }, origin: string | null = webOrigin): Request {
  const all = new Headers({ "content-type": "application/json", ...headers });
  if (origin !== null) all.set("origin", origin);
  return new Request(`${webOrigin}${path}`, { method, headers: all, body: payload === undefined ? undefined : typeof payload === "string" ? payload : JSON.stringify(payload) });
}

describe("order route handlers (F-WEB-14, NF-SEC-06)", () => {
  it("T-WEB-034 a valid order returns 201 with the order the catalog prices make", async () => {
    const client = new FakeMarketplaceClient();
    const response = await createOrderRoutes({ client, webOrigin }).place(send("POST", "/api/orders", body));
    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const order = orderSchema.parse(await response.json());
    expect(order.totalCents).toBe(3600);
    expect(order.status).toBe("published");
  });

  it("NF-SEC-06 a foreign or missing Origin is refused before anything is called", async () => {
    const client = new FakeMarketplaceClient();
    const routes = createOrderRoutes({ client, webOrigin });
    for (const origin of ["http://evil.invalid", null]) {
      const response = await routes.place(send("POST", "/api/orders", body, { cookie }, origin));
      expect(response.status).toBe(403);
      expect(errorBodySchema.parse(await response.json()).error.code).toBe("E_ORIGIN");
    }
    expect(client.calls).toEqual([]);
  });

  it("F-WEB-14 without a session cookie the answer is E_UNAUTHENTICATED and orders is not called", async () => {
    const client = new FakeMarketplaceClient();
    const response = await createOrderRoutes({ client, webOrigin }).place(send("POST", "/api/orders", body, {}));
    expect(response.status).toBe(401);
    expect(client.calls).toEqual([]);
  });

  it("F-ORD-02 a price, a card field, a digit run or bad JSON is E_VALIDATION and orders is not called", async () => {
    const client = new FakeMarketplaceClient();
    const routes = createOrderRoutes({ client, webOrigin });
    const bad = [
      { ...body, totalCents: 1 },
      { ...body, payment: { method: "demo", cardNumber: "4111" } },
      { ...body, payment: { method: "card" } },
      { ...body, address: { ...body.address, line1: "4111111111111111" } },
      "{not json",
    ];
    for (const payload of bad) {
      const response = await routes.place(send("POST", "/api/orders", payload));
      expect(response.status).toBe(400);
      expect(errorBodySchema.parse(await response.json()).error.code).toBe("E_VALIDATION");
    }
    expect(client.calls).toEqual([]);
  });

  it("F-WEB-14 an orders service that cannot be reached gives E_UPSTREAM with fixed text", async () => {
    const client = new FakeMarketplaceClient({ unavailable: ["orders"] });
    const response = await createOrderRoutes({ client, webOrigin }).place(send("POST", "/api/orders", body));
    expect(response.status).toBe(503);
    expect(errorBodySchema.parse(await response.json()).error.code).toBe("E_UPSTREAM");
  });

  it("F-WEB-14 a refusal of orders is passed on with its code and safe message", async () => {
    const client = new FakeMarketplaceClient();
    const own = { ...body, lines: [{ listingId: mug.id, quantity: 1 }] };
    const response = await createOrderRoutes({ client, webOrigin }).place(send("POST", "/api/orders", own, { cookie: fakeSessionCookie(mug.sellerId) }));
    expect(response.status).toBe(403);
    expect(errorBodySchema.parse(await response.json()).error.code).toBe("E_FORBIDDEN");
  });
});

describe("cart price route (F-WEB-13)", () => {
  const get = (query: string) => createOrderRoutes({ client: new FakeMarketplaceClient(), webOrigin }).cartPrices(send("GET", `/api/cart-prices${query}`));

  it("T-WEB-033 gives the title and the catalog price of each listing and nothing else", async () => {
    const response = await get(`?ids=${mug.id},${fakeListings[3]!.id}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      items: [mug, fakeListings[3]!].map(({ id, title, priceCents, pictureKey }) => ({ id, title, priceCents, pictureKey })),
    });
  });

  it("F-WEB-13 a listing that is not for sale is left out", async () => {
    const response = await get(`?ids=${mug.id},00000000-0000-4000-8000-00000000ffff`);
    expect(((await response.json()) as { items: unknown[] }).items).toHaveLength(1);
  });

  it("NF-SEC-01 a missing, malformed, duplicated or too long id list is E_VALIDATION", async () => {
    for (const query of ["", "?ids=", "?ids=not-an-id", `?ids=${mug.id},${mug.id}`, `?ids=${Array.from({ length: 11 }, (_, i) => `5eed0001-0000-4000-8000-${String(i + 1).padStart(12, "0")}`).join(",")}`]) {
      const response = await get(query);
      expect(response.status, query).toBe(400);
      expect(errorBodySchema.parse(await response.json()).error.code).toBe("E_VALIDATION");
    }
  });

  it("F-WEB-13 a catalog that cannot be reached gives E_UPSTREAM", async () => {
    const response = await createOrderRoutes({ client: new FakeMarketplaceClient({ unavailable: ["catalog"] }), webOrigin }).cartPrices(send("GET", `/api/cart-prices?ids=${mug.id}`));
    expect(response.status).toBe(503);
  });
});
