import { describe, expect, it } from "vitest";
import { errorBodySchema } from "../../../contracts/errors";
import { fakeListings, fakeSessionCookie } from "../../src/shared/lib/fake-catalog-data";
import { FakeMarketplaceClient } from "../../src/shared/lib/fake-marketplace-client";
import { createListingRoutes } from "../../src/server/listing-routes";

const webOrigin = "http://web.invalid:3000";
const cookie = fakeSessionCookie("u-new");
const body = { title: "Desk lamp", description: "A small lamp.", priceCents: 1800, categorySlug: "home", pictureKey: "lamp" };

function send(method: string, path: string, payload: unknown, headers: Record<string, string> = { cookie }, origin: string | null = webOrigin): Request {
  const all = new Headers({ "content-type": "application/json", ...headers });
  if (origin !== null) all.set("origin", origin);
  return new Request(`${webOrigin}${path}`, { method, headers: all, body: payload === undefined ? undefined : typeof payload === "string" ? payload : JSON.stringify(payload) });
}

describe("listing route handlers (F-WEB-07, F-WEB-08, NF-SEC-06)", () => {
  it("T-WEB-017 a valid create returns 201 with the listing and passes the cookie on", async () => {
    const client = new FakeMarketplaceClient({ listings: [] });
    const response = await createListingRoutes({ client, webOrigin }).create(send("POST", "/api/listings", body));
    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({ title: "Desk lamp", status: "published", sellerId: "u-new" });
  });

  it("F-WEB-11 the owner reads the status of a listing with the cookie, and a bad id or no cookie is refused", async () => {
    const mine = { ...fakeListings[0]!, status: "held" as const, holdReason: "spam_model" };
    const client = new FakeMarketplaceClient({ listings: [mine] });
    const routes = createListingRoutes({ client, webOrigin });
    const get = (id: string, headers: Record<string, string>) => routes.get(new Request(`${webOrigin}/api/listings/${id}`, { headers }), id);
    const ok = await get(mine.id, { cookie: fakeSessionCookie(mine.sellerId) });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ status: "held", holdReason: "spam_model" });
    expect((await get("not-an-id", { cookie })).status).toBe(400);
    expect((await get(mine.id, {})).status).toBe(401);
  });

  it("NF-SEC-06 a foreign or missing Origin is refused before anything is called", async () => {
    const client = new FakeMarketplaceClient({ listings: [] });
    const routes = createListingRoutes({ client, webOrigin });
    for (const origin of ["http://evil.invalid", null]) {
      const response = await routes.create(send("POST", "/api/listings", body, { cookie }, origin));
      expect(response.status).toBe(403);
      expect(errorBodySchema.parse(await response.json()).error.code).toBe("E_ORIGIN");
    }
    expect(client.calls).toEqual([]);
  });

  it("F-WEB-07 without a session cookie the answer is E_UNAUTHENTICATED and catalog is not called", async () => {
    const client = new FakeMarketplaceClient({ listings: [] });
    const response = await createListingRoutes({ client, webOrigin }).create(send("POST", "/api/listings", body, {}));
    expect(response.status).toBe(401);
    expect(client.calls).toEqual([]);
  });

  it("NF-SEC-01 a body with an unknown field (a seller id), a bad picture or bad JSON is E_VALIDATION and catalog is not called", async () => {
    const client = new FakeMarketplaceClient({ listings: [] });
    const routes = createListingRoutes({ client, webOrigin });
    for (const bad of [{ ...body, sellerId: "x" }, { ...body, pictureKey: "photo" }, "{not json"]) {
      const response = await routes.create(send("POST", "/api/listings", bad));
      expect(response.status).toBe(400);
      expect(errorBodySchema.parse(await response.json()).error.code).toBe("E_VALIDATION");
    }
    expect(client.calls).toEqual([]);
  });

  it("F-WEB-07 a body over 16 KiB is E_TOO_LARGE", async () => {
    const client = new FakeMarketplaceClient({ listings: [] });
    const response = await createListingRoutes({ client, webOrigin }).create(send("POST", "/api/listings", JSON.stringify({ ...body, description: "d".repeat(20000) })));
    expect(response.status).toBe(413);
  });

  it("F-WEB-07 a catalog that cannot be reached gives E_UPSTREAM with fixed text", async () => {
    const client = new FakeMarketplaceClient({ unavailable: ["catalog"] });
    const response = await createListingRoutes({ client, webOrigin }).create(send("POST", "/api/listings", body));
    expect(response.status).toBe(503);
    expect(errorBodySchema.parse(await response.json()).error.code).toBe("E_UPSTREAM");
  });

  it("F-WEB-08 update and archive work for the owner and pass on a refusal for someone else", async () => {
    const listing = fakeListings[0]!;
    const client = new FakeMarketplaceClient();
    const routes = createListingRoutes({ client, webOrigin });
    const mine = { cookie: fakeSessionCookie(listing.sellerId) };
    const patched = await routes.update(send("PATCH", `/api/listings/${listing.id}`, { title: "Renamed" }, mine), listing.id);
    expect(patched.status).toBe(200);
    expect(await patched.json()).toMatchObject({ title: "Renamed" });
    const refused = await routes.archive(send("POST", `/api/listings/${listing.id}/archive`, undefined, { cookie }), listing.id);
    expect(refused.status).toBe(403);
    const archived = await routes.archive(send("POST", `/api/listings/${listing.id}/archive`, undefined, mine), listing.id);
    expect(archived.status).toBe(200);
    expect(await archived.json()).toMatchObject({ archived: true });
  });

  it("NF-ZT-08 an id that is not a UUID is E_VALIDATION and catalog is not called", async () => {
    const client = new FakeMarketplaceClient();
    const routes = createListingRoutes({ client, webOrigin });
    const response = await routes.update(send("PATCH", "/api/listings/x", { title: "T" }), "../../etc");
    expect(response.status).toBe(400);
    expect(client.calls).toEqual([]);
  });

  it("F-WEB-08 an empty update body is E_VALIDATION", async () => {
    const listing = fakeListings[0]!;
    const response = await createListingRoutes({ client: new FakeMarketplaceClient(), webOrigin }).update(send("PATCH", "/x", {}, { cookie: fakeSessionCookie(listing.sellerId) }), listing.id);
    expect(response.status).toBe(400);
  });
});
