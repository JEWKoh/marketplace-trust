import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { createHttpMarketplaceClient } from "@/server/clients/http-marketplace-client";
import { FakeMarketplaceClient } from "@/shared/lib/fake-marketplace-client";
import { MarketplaceClientProvider } from "@/shared/lib/marketplace-client-context";
import type { MarketplaceClient } from "@/shared/lib/marketplace-client";
import { ServiceStatus } from "./ServiceStatus";

function renderWith(client: MarketplaceClient): void {
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrap = (children: ReactNode) => (
    <QueryClientProvider client={queries}>
      <MarketplaceClientProvider client={client}>{children}</MarketplaceClientProvider>
    </QueryClientProvider>
  );
  render(wrap(<ServiceStatus />));
}

/** The same assertions run for every implementation of the interface (T-CLI-002). */
async function assertOrdersDownOthersUp(): Promise<void> {
  expect(await screen.findByText("Catalog: available")).toBeTruthy();
  expect(await screen.findByText("Orders: not available")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Service status" })).toBeTruthy();
}

const urls = {
  IDENTITY_URL: "http://identity.invalid:1",
  CATALOG_URL: "http://catalog.invalid:2",
  COMMUNITY_URL: "http://community.invalid:3",
  ORDERS_URL: "http://orders.invalid:4",
  MODERATION_URL: "http://moderation.invalid:5",
};

describe("a component and the MarketplaceClient interface (NF-CLI-01)", () => {
  it("T-CLI-002 passes with the fake", async () => {
    renderWith(new FakeMarketplaceClient({ unavailable: ["orders"] }));
    await assertOrdersDownOthersUp();
  });

  it("T-CLI-002 passes with a second implementation and no change in the component", async () => {
    const fetchImpl = (async (input: RequestInfo | URL) => {
      if (String(input).startsWith(urls.ORDERS_URL)) throw new TypeError("fetch failed");
      return Response.json({ status: "ok" });
    }) as unknown as typeof fetch;
    renderWith(createHttpMarketplaceClient({ fetchImpl, env: urls }));
    await assertOrdersDownOthersUp();
  });
});
