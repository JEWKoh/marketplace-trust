import Link from "next/link";
import type { AccountState } from "../../../server/session";
import { formatPrice } from "../../../shared/lib/format-price";
import { dayOf, orderStatusNotes, orderStatusWords } from "../../../shared/lib/order-words";
import type { OrdersClient } from "../../../shared/lib/marketplace-client";
import { Breadcrumbs } from "../../../shared/ui/Breadcrumbs";
import { problemView } from "../../../shared/ui/ResultProblem";
import { signInPrompt } from "./sign-in-prompt";

type Props = { client: OrdersClient; state: AccountState; cookie: string | undefined; id: string };

/** The order confirmation and detail page (F-WEB-14): the order number, the status in words, the lines and the total. Only the buyer can read it. */
export async function OrderDetailView({ client, state, cookie, id }: Props) {
  if (state.state !== "signed-in" || cookie === undefined) return signInPrompt(state, "Your order");
  const result = await client.getOrder(cookie, id);
  if (result.kind !== "ok") return problemView(result, `/orders/${id}`);
  const order = result.data;
  return (
    <>
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Your orders", href: "/orders" }, { label: `Order ${order.orderNumber}` }]} />
      <h1>{`Order ${order.orderNumber}`}</h1>
      <p>{`Status: ${orderStatusWords[order.status]}`}</p>
      {orderStatusNotes[order.status] === undefined ? null : <p>{orderStatusNotes[order.status]}</p>}
      <p className="muted">{`Placed on ${dayOf(order.createdAt)}`}</p>
      <table className="listing-table">
        <caption>Items in this order</caption>
        <thead>
          <tr>
            <th scope="col">Item</th>
            <th scope="col">Price</th>
            <th scope="col">Quantity</th>
            <th scope="col">Subtotal</th>
          </tr>
        </thead>
        <tbody>
          {order.lines.map((line) => (
            <tr key={line.listingId}>
              <th scope="row" data-label="Item">
                <Link href={`/p/${line.listingId}`}>{line.title}</Link>
              </th>
              <td data-label="Price">{formatPrice(line.unitPriceCents)}</td>
              <td data-label="Quantity">{line.quantity}</td>
              <td data-label="Subtotal">{formatPrice(line.unitPriceCents * line.quantity)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="price">{`Total: ${formatPrice(order.totalCents)}`}</p>
      <p>Demo payment, no card was used.</p>
      <h2>Delivery address</h2>
      <p>
        {order.address.name}
        <br />
        {order.address.line1}
        <br />
        {`${order.address.postcode} ${order.address.city}`}
        <br />
        {order.address.country}
      </p>
    </>
  );
}
