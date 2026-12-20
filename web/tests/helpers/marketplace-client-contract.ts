import { describe, expect, it } from "vitest";
import { fakeCategories, fakeListings, fakeSessionCookie } from "../../src/shared/lib/fake-catalog-data";
import { serviceNames, type MarketplaceClient } from "../../src/shared/lib/marketplace-client";

/** "up": every service answers. "down": no service can be reached. */
export type ClientScenario = "up" | "down";

/**
 * One suite for every MarketplaceClient (NF-CLI-01). The fake and the real client both run it, so either
 * one can replace the other without a change in a component.
 */
export function runMarketplaceClientContract(name: string, makeClient: (scenario: ClientScenario) => MarketplaceClient): void {
  describe(`MarketplaceClient contract: ${name}`, () => {
    it("T-CLI-001 a service that is up answers ok with the health body", async () => {
      const client = makeClient("up");
      for (const service of serviceNames) {
        expect(await client.getServiceHealth(service), service).toEqual({ kind: "ok", data: { status: "ok" } });
      }
    });

    it("T-CLI-001 a service that cannot be reached is unavailable and the call does not throw", async () => {
      const client = makeClient("down");
      for (const service of serviceNames) {
        expect(await client.getServiceHealth(service), service).toEqual({ kind: "unavailable" });
      }
    });

    it("T-CLI-001 the same call gives the same answer twice", async () => {
      const client = makeClient("up");
      expect(await client.getServiceHealth("catalog")).toEqual(await client.getServiceHealth("catalog"));
    });

    it("T-CLI-001 the answer never carries a token, a stack or a raw body", async () => {
      for (const scenario of ["up", "down"] as const) {
        const text = JSON.stringify(await makeClient(scenario).getServiceHealth("identity"));
        expect(text).not.toMatch(/token|bearer|stack|at \w+ \(/i);
      }
    });

    it("T-CLI-001 catalog: categories and pictures are listed", async () => {
      const client = makeClient("up");
      const categories = await client.getCategories();
      expect(categories.kind === "ok" && categories.data.categories.map((category) => category.slug)).toEqual(fakeCategories.map((category) => category.slug));
      const pictures = await client.getPictures();
      expect(pictures.kind === "ok" && pictures.data.pictures).toHaveLength(12);
    });

    it("T-CLI-001 catalog: the home feed has 8 listings", async () => {
      const feed = await makeClient("up").getHomeFeed();
      expect(feed.kind === "ok" && feed.data.items).toHaveLength(8);
    });

    it("T-CLI-001 catalog: a published listing is returned and an unknown one is an E_NOT_FOUND error", async () => {
      const client = makeClient("up");
      const known = fakeListings[0]!;
      const found = await client.getListing(known.id);
      expect(found.kind === "ok" && found.data.id).toBe(known.id);
      const unknown = await client.getListing("00000000-0000-4000-8000-00000000ffff");
      expect(unknown.kind === "error" && unknown.error.code).toBe("E_NOT_FOUND");
    });

    it("T-CLI-001 catalog: when catalog cannot be reached every call is unavailable and none throws", async () => {
      const client = makeClient("down");
      expect(await client.getCategories()).toEqual({ kind: "unavailable" });
      expect(await client.getPictures()).toEqual({ kind: "unavailable" });
      expect(await client.getHomeFeed()).toEqual({ kind: "unavailable" });
      expect(await client.getListing(fakeListings[0]!.id)).toEqual({ kind: "unavailable" });
    });
  });

  describe(`MarketplaceClient contract, orders: ${name}`, () => {
    const buyerCookie = fakeSessionCookie("u-buyer-1");
    const input = {
      lines: [{ listingId: fakeListings[0]!.id, quantity: 2 }],
      address: { name: "Bea Buyer", line1: "12 Demo Street", city: "Sampletown", postcode: "10115", country: "Demo Land" },
      payment: { method: "demo" },
    } as const;

    it("T-CLI-001 orders: a placed order has the catalog total and shows in the history and in the order lookup", async () => {
      const client = makeClient("up");
      const placed = await client.placeOrder(buyerCookie, input);
      expect(placed.kind === "ok" && placed.data.totalCents).toBe(fakeListings[0]!.priceCents * 2);
      const id = placed.kind === "ok" ? placed.data.id : "";
      const history = await client.getOrders(buyerCookie);
      expect(history.kind === "ok" && history.data.items.map((order) => order.id)).toContain(id);
      const one = await client.getOrder(buyerCookie, id);
      expect(one.kind === "ok" && one.data.id).toBe(id);
    });

    it("T-CLI-001 orders: the seller list answers with a page", async () => {
      const seen = await makeClient("up").getSellerOrders(fakeSessionCookie(fakeListings[0]!.sellerId));
      expect(seen.kind === "ok" && seen.data.pageSize).toBe(20);
    });

    it("T-CLI-001 orders: when orders cannot be reached every call is unavailable and none throws", async () => {
      const client = makeClient("down");
      expect(await client.placeOrder(buyerCookie, input)).toEqual({ kind: "unavailable" });
      expect(await client.getOrders(buyerCookie)).toEqual({ kind: "unavailable" });
      expect(await client.getOrder(buyerCookie, "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e")).toEqual({ kind: "unavailable" });
      expect(await client.getSellerOrders(buyerCookie)).toEqual({ kind: "unavailable" });
    });
  });
}
