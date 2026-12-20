import type { CatalogClient } from "../../../shared/lib/marketplace-client";
import type { AccountState } from "../../../server/session";
import { problemView } from "../../../shared/ui/ResultProblem";
import { Breadcrumbs } from "../../../shared/ui/Breadcrumbs";
import { SellPanel } from "./SellPanel";
import { sellerGate } from "./sell-gate";

type Props = { client: CatalogClient; state: AccountState; cookie: string | undefined };

/** The sell page (F-WEB-07). Buyers are offered Become a seller. Catalog still refuses a create from anyone but a seller. */
export async function SellView({ client, state }: Props) {
  const gate = sellerGate(state, "Sell an item", "panel");
  if (gate !== null) return gate;
  const [categories, pictures] = await Promise.all([client.getCategories(), client.getPictures()]);
  if (categories.kind !== "ok") return problemView(categories, "/sell");
  if (pictures.kind !== "ok") return problemView(pictures, "/sell");
  return (
    <>
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Sell" }]} />
      <h1>Sell an item</h1>
      <SellPanel categories={categories.data.categories} pictures={pictures.data.pictures} />
    </>
  );
}
