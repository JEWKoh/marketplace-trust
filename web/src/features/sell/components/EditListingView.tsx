import { notFound } from "next/navigation";
import type { CatalogClient, ListingDetail } from "../../../shared/lib/marketplace-client";
import type { AccountState } from "../../../server/session";
import { Breadcrumbs } from "../../../shared/ui/Breadcrumbs";
import { problemView } from "../../../shared/ui/ResultProblem";
import { SellPanel } from "./SellPanel";
import { sellerGate } from "./sell-gate";

type Props = { client: CatalogClient; state: AccountState; cookie: string | undefined; id: string };

/** Pages of own listings searched for the one to edit. A seller has far fewer than this. */
const maxPages = 50;

/** The edit page (F-WEB-08). The listing must be one of the seller's own, otherwise it is the not-found page. */
export async function EditListingView({ client, state, cookie, id }: Props) {
  const gate = sellerGate(state, "Edit listing", "link");
  if (gate !== null) return gate;
  const retry = `/sell/${id}`;
  if (cookie === undefined) return sellerGate({ state: "signed-out" }, "Edit listing", "link");
  let listing: ListingDetail | undefined;
  for (let page = 1; page <= maxPages && listing === undefined; page += 1) {
    const own = await client.getOwnListings(cookie, page);
    if (own.kind !== "ok") return problemView(own, retry);
    listing = own.data.items.find((candidate) => candidate.id === id);
    if (page * own.data.pageSize >= own.data.total) break;
  }
  if (listing === undefined || listing.archived) notFound();
  const [categories, pictures] = await Promise.all([client.getCategories(), client.getPictures()]);
  if (categories.kind !== "ok") return problemView(categories, retry);
  if (pictures.kind !== "ok") return problemView(pictures, retry);
  const { title, description, priceCents, categorySlug, pictureKey } = listing;
  return (
    <>
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Dashboard", href: "/dashboard" }, { label: "Edit listing" }]} />
      <h1>Edit listing</h1>
      <p className="muted">A changed listing is checked again before it is shown.</p>
      <SellPanel categories={categories.data.categories} pictures={pictures.data.pictures} editing={{ id, initial: { title, description, priceCents, categorySlug, pictureKey } }} />
    </>
  );
}
