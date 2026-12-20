import { createHttpMarketplaceClient } from "./clients/http-marketplace-client";
import type { MarketplaceClient } from "../shared/lib/marketplace-client";

let client: MarketplaceClient | undefined;

/** One real MarketplaceClient for the web server. Pages pass it to their views, tests pass a fake. */
export function getMarketplaceClient(): MarketplaceClient {
  client ??= createHttpMarketplaceClient();
  return client;
}
