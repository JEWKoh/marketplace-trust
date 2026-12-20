import Link from "next/link";
import type { AccountState } from "../../../server/session";
import { formatPrice } from "../../../shared/lib/format-price";
import { dayOf } from "../../../shared/lib/order-words";
import type { OrdersClient } from "../../../shared/lib/marketplace-client";
import { Breadcrumbs } from "../../../shared/ui/Breadcrumbs";
import { OrderStatusChip } from "../../../shared/ui/OrderStatusChip";
import { Pagination } from "../../../shared/ui/Pagination";
import { problemView } from "../../../shared/ui/ResultProblem";
import { DashboardNav, sellerGate } from "../../sell";

type Props = { client: OrdersClient; state: AccountState; cookie: string | undefined; page: number };

/** The orders tab of the seller dashboard (F-WEB-16): the lines for own listings with the buyer's display name and the status in words. No address. */
export async function SellerOrdersView({ client, state, cookie, page }: Props) {
  const gate = sellerGate(state, "Dashboard", "link");
  if (gate !== null) return gate;
  if (cookie === undefined) return sellerGate({ state: "signed-out" }, "Dashboard", "link");
  const retry = page > 1 ? `/dashboard/orders?page=${page}` : "/dashboard/orders";
  const result = await client.getSellerOrders(cookie, page);
  if (result.kind !== "ok") return problemView(result, retry);
  const { items, total, pageSize } = result.data;
  return (
    <>
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Dashboard", href: "/dashboard" }, { label: "Orders" }]} />
      <h1>Dashboard</h1>
      <DashboardNav current="orders" />
      {items.length === 0 ? (
        <section aria-labelledby="no-seller-orders-title" className="notice">
          <h2 id="no-seller-orders-title">No orders yet</h2>
          <p>Orders for your listings will appear here with their status.</p>
        </section>
      ) : (
        <table className="listing-table">
          <caption>Orders for your listings</caption>
          <thead>
            <tr>
              <th scope="col">Order</th>
              <th scope="col">Placed</th>
              <th scope="col">Buyer</th>
              <th scope="col">Items</th>
              <th scope="col">Amount</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <th scope="row" data-label="Order">{`Order ${item.orderNumber}`}</th>
                <td data-label="Placed">{dayOf(item.createdAt)}</td>
                <td data-label="Buyer">{item.buyerName}</td>
                <td data-label="Items">
                  <ul>
                    {item.lines.map((line) => (
                      <li key={line.listingId}>
                        {line.quantity} x <Link href={`/p/${line.listingId}`}>{line.title}</Link>
                      </li>
                    ))}
                  </ul>
                </td>
                <td data-label="Amount">{formatPrice(item.lines.reduce((sum, line) => sum + line.unitPriceCents * line.quantity, 0))}</td>
                <td data-label="Status">
                  <OrderStatusChip status={item.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Pagination page={page} pageSize={pageSize} total={total} hrefFor={(number) => (number === 1 ? "/dashboard/orders" : `/dashboard/orders?page=${number}`)} />
    </>
  );
}
