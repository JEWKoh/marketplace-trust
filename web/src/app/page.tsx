import { HomeView } from "../features/browse";
import { getMarketplaceClient } from "../server/marketplace";

export default async function HomePage() {
  return HomeView({ client: getMarketplaceClient() });
}
