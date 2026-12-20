import Link from "next/link";
import type { AccountState } from "../../../server/session";
import { formatPrice } from "../../../shared/lib/format-price";
import { dayOf } from "../../../shared/lib/order-words";
import type { OrdersClient } from "../../../shared/lib/marketplace-client";
import { Breadcrumbs } from "../../../shared/ui/Breadcrumbs";
import { OrderStatusChip } from "../../../shared/ui/OrderStatusChip";
import { Pagination } from "../../../shared/ui/Pagination";
import { problemView } from "../../../shared/ui/ResultProblem";
import { signInPrompt } from "./sign-in-prompt";

type Props = { client: OrdersClient; state: AccountState; cookie: string | undefined; page: number };

/** The order history page (F-WEB-15): the own orders of the buyer, newest first, with the status in words. */
export async function OrderHistoryView({ client, state, cookie, page }: Props) {
  if (state.state !== "signed-in" || cookie === undefined) return signInPrompt(state, "Your orders");
  const retry = page > 1 ? `/orders?page=${page}` : "/orders";
  const result = await client.getOrders(cookie, page);
  if (result.kind !== "ok") return problemView(result, retry);
  const { items, total, pageSize } = result.data;
  return (
    <>
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Your orders" }]} />
      <h1>Your orders</h1>
      {items.length === 0 ? (
        <section aria-labelledby="no-orders-title" className="notice">
          <h2 id="no-orders-title">No orders yet</h2>
          <p>Your orders will appear here with their status.</p>
          <Link href="/" className="button button-primary">
            Start shopping
          </Link>
        </section>
      ) : (
        <table className="listing-table">
          <caption>Your orders</caption>
          <thead>
            <tr>
              <th scope="col">Order</th>
              <th scope="col">Placed</th>
              <th scope="col">Total</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <th scope="row" data-label="Order">
                  <Link href={`/orders/${item.id}`}>{`Order ${item.orderNumber}`}</Link>
                </th>
                <td data-label="Placed">{dayOf(item.createdAt)}</td>
                <td data-label="Total">{formatPrice(item.totalCents)}</td>
                <td data-label="Status">
                  <OrderStatusChip status={item.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Pagination page={page} pageSize={pageSize} total={total} hrefFor={(number) => (number === 1 ? "/orders" : `/orders?page=${number}`)} />
    </>
  );
}
