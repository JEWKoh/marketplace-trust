import type { Metadata } from "next";
import { SellView } from "../../features/sell";
import { getMarketplaceClient } from "../../server/marketplace";
import { getAccountState, getRequestCookie } from "../../server/session";

export const metadata: Metadata = { title: "Sell an item" };

export default async function SellPage() {
  return SellView({ client: getMarketplaceClient(), state: await getAccountState(), cookie: await getRequestCookie() });
}
