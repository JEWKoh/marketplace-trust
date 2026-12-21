import Link from "next/link";
import { formatPrice } from "../../../shared/lib/format-price";
import type { CatalogClient, ReviewsClient } from "../../../shared/lib/marketplace-client";
import type { AccountState } from "../../../server/session";
import { SentimentTrendSection } from "../../community";
import { Breadcrumbs } from "../../../shared/ui/Breadcrumbs";
import { Pagination } from "../../../shared/ui/Pagination";
import { problemView } from "../../../shared/ui/ResultProblem";
import { ArchiveButton } from "./ArchiveButton";
import { DashboardNav } from "./DashboardNav";
import { OwnListingStatus } from "./OwnListingStatus";
import { sellerGate } from "./sell-gate";

type Props = { client: CatalogClient & ReviewsClient; state: AccountState; cookie: string | undefined; page: number };

/** The listings part of the seller dashboard (F-WEB-08): every own listing with its status and reason in words, Edit and Archive. */
export async function DashboardListingsView({ client, state, cookie, page }: Props) {
  const gate = sellerGate(state, "Dashboard", "link");
  if (gate !== null) return gate;
  const retry = page > 1 ? `/dashboard?page=${page}` : "/dashboard";
  if (cookie === undefined) return sellerGate({ state: "signed-out" }, "Dashboard", "link");
  const own = await client.getOwnListings(cookie, page);
  if (own.kind !== "ok") return problemView(own, retry);
  const { items, total, pageSize } = own.data;
  const trend = items[0] === undefined ? null : await SentimentTrendSection({ client, cookie, sellerId: items[0].sellerId });
  return (
    <>
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Dashboard" }]} />
      <h1>Dashboard</h1>
      <DashboardNav current="listings" />
      {items.length === 0 ? (
        <section aria-labelledby="no-listings-title" className="notice">
          <h2 id="no-listings-title">No listings yet</h2>
          <p>Your listings will appear here with their status.</p>
          <Link href="/sell" className="button button-primary">
            Sell an item
          </Link>
        </section>
      ) : (
        <table className="listing-table">
          <caption>Your listings</caption>
          <thead>
            <tr>
              <th scope="col">Title</th>
              <th scope="col">Price</th>
              <th scope="col">Status</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              return (
                <tr key={item.id}>
                  <th scope="row" data-label="Title">
                    <Link href={`/p/${item.id}`}>{item.title}</Link>
                  </th>
                  <td data-label="Price">{formatPrice(item.priceCents)}</td>
                  <td data-label="Status">
                    <OwnListingStatus id={item.id} status={item.status} holdReason={item.holdReason} />
                    {item.archived ? <p>Archived</p> : null}
                  </td>
                  <td data-label="Actions">
                    {item.archived ? null : (
                      <div className="actions">
                        <Link href={`/sell/${item.id}`} className="button button-secondary" aria-label={`Edit ${item.title}`}>
                          Edit
                        </Link>
                        <ArchiveButton id={item.id} title={item.title} />
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <Pagination page={page} pageSize={pageSize} total={total} hrefFor={(number) => (number === 1 ? "/dashboard" : `/dashboard?page=${number}`)} />
      {trend}
    </>
  );
}
