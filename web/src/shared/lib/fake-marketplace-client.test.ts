import { describe, expect, it } from "vitest";
import { runMarketplaceClientContract } from "../../../tests/helpers/marketplace-client-contract";
import { fakeListings, fakeSessionCookie } from "./fake-catalog-data";
import { FakeMarketplaceClient } from "./fake-marketplace-client";

runMarketplaceClientContract("FakeMarketplaceClient", (scenario) =>
  scenario === "up" ? new FakeMarketplaceClient() : new FakeMarketplaceClient({ unavailable: "all" }),
);

describe("FakeMarketplaceClient", () => {
  it("T-CLI-001 can make one service unavailable and records its calls", async () => {
    const client = new FakeMarketplaceClient({ unavailable: ["orders"] });
    expect(await client.getServiceHealth("orders")).toEqual({ kind: "unavailable" });
    expect(await client.getServiceHealth("catalog")).toEqual({ kind: "ok", data: { status: "ok" } });
    expect(client.calls).toEqual(["getServiceHealth:orders", "getServiceHealth:catalog"]);
  });

  it("T-CLI-001 search filters by text, category and price, sorts, and pages 12 at a time", async () => {
    const client = new FakeMarketplaceClient();
    const stationery = await client.searchListings({ category: "stationery", sort: "price_desc" });
    expect(stationery.kind === "ok" && stationery.data.items.map((item) => item.categorySlug)).toEqual(["stationery", "stationery", "stationery"]);
    expect(stationery.kind === "ok" && stationery.data.items.map((item) => item.priceCents)).toEqual([2600, 2100, 1200]);
    const range = await client.searchListings({ minPrice: 2000, maxPrice: 2600 });
    expect(range.kind === "ok" && range.data.total).toBe(fakeListings.filter((l) => l.priceCents >= 2000 && l.priceCents <= 2600).length);
    const text = await client.searchListings({ q: "TEAPOT" });
    expect(text.kind === "ok" && text.data.items.map((item) => item.title)).toEqual(["Ceramic Teapot"]);
    const second = await client.searchListings({ page: 2 });
    expect(second.kind === "ok" && second.data.items).toEqual([]);
  });

  it("T-CLI-001 only the owner sees a held or archived listing, and own listings list every status", async () => {
    const held = { ...fakeListings[1]!, status: "held" as const, holdReason: "trust_unavailable" };
    const client = new FakeMarketplaceClient({ listings: [fakeListings[0]!, held] });
    expect((await client.getListing(held.id)).kind).toBe("error");
    expect((await client.getListing(held.id, fakeSessionCookie(held.sellerId))).kind).toBe("ok");
    const own = await client.getOwnListings(fakeSessionCookie(held.sellerId), 1);
    expect(own.kind === "ok" && own.data.items.map((item) => item.status)).toEqual(["published", "held"]);
    expect(await client.getOwnListings("", 1)).toMatchObject({ kind: "error", error: { code: "E_UNAUTHENTICATED" } });
  });

  it("T-CLI-001 create, update and archive work for the owner and refuse anyone else", async () => {
    const client = new FakeMarketplaceClient({ listings: [] });
    const cookie = fakeSessionCookie("u-new");
    const created = await client.createListing(cookie, { title: "Mug", description: "A mug.", priceCents: 1800, categorySlug: "home", pictureKey: "mug" }, {});
    expect(created.kind === "ok" && created.data.status).toBe("published");
    const id = created.kind === "ok" ? created.data.id : "";
    expect(await client.updateListing(fakeSessionCookie("other"), id, { title: "Hijack" }, {})).toMatchObject({ kind: "error", error: { code: "E_FORBIDDEN" } });
    const updated = await client.updateListing(cookie, id, { title: "Mug 2" }, {});
    expect(updated.kind === "ok" && updated.data.title).toBe("Mug 2");
    const archived = await client.archiveListing(cookie, id, {});
    expect(archived.kind === "ok" && archived.data.archived).toBe(true);
    expect((await client.getListing(id)).kind).toBe("error");
  });
});
