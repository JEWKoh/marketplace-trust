import { describe, expect, it } from "vitest";
import { runMarketplaceClientContract } from "../../../tests/helpers/marketplace-client-contract";
import { createHttpMarketplaceClient } from "./http-marketplace-client";

const urls = {
  IDENTITY_URL: "http://identity.invalid:1",
  CATALOG_URL: "http://catalog.invalid:2",
  COMMUNITY_URL: "http://community.invalid:3",
  ORDERS_URL: "http://orders.invalid:4",
  MODERATION_URL: "http://moderation.invalid:5",
};

const answering = (async () => Response.json({ status: "ok" })) as unknown as typeof fetch;
const refusing = (async () => {
  throw new TypeError("fetch failed");
}) as unknown as typeof fetch;

runMarketplaceClientContract("http client with a stubbed fetch", (scenario) =>
  createHttpMarketplaceClient({ fetchImpl: scenario === "up" ? answering : refusing, env: urls }),
);

describe("http MarketplaceClient", () => {
  it("T-WEB-047 a health answer with a wrong body is unavailable", async () => {
    const wrong = (async () => Response.json({ status: "ok", version: "1.2.3" })) as unknown as typeof fetch;
    const client = createHttpMarketplaceClient({ fetchImpl: wrong, env: urls });
    expect(await client.getServiceHealth("catalog")).toEqual({ kind: "unavailable" });
  });

  it("F-WEB-20 the health call sends no token", async () => {
    const seen: Headers[] = [];
    const spy = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      seen.push(new Headers(init?.headers));
      return Response.json({ status: "ok" });
    }) as unknown as typeof fetch;
    await createHttpMarketplaceClient({ fetchImpl: spy, env: urls }).getServiceHealth("orders");
    expect(seen[0]?.has("authorization")).toBe(false);
  });
});
