"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useCartPrices } from "../../../hooks/use-cart-prices";
import { formatPrice } from "../../../shared/lib/format-price";
import { useCartStore } from "../../../store/cart-store";

/**
 * The cart page (F-WEB-13). The browser keeps listing ids and quantities only. Titles and prices are read from
 * catalog for those ids, and the line totals and the cart total are computed here and never stored (NF-ST-03).
 */
export function CartView() {
  const lines = useCartStore((state) => state.cartLines);
  const removeLine = useCartStore((state) => state.removeLine);
  const [ready, setReady] = useState(false);

  // Local storage is read after the first render. Invalid data is discarded there (NF-ZT-08).
  useEffect(() => {
    void Promise.resolve(useCartStore.persist.rehydrate()).then(() => setReady(true));
  }, []);

  const ids = ready ? lines.map((line) => line.listingId) : [];
  const prices = useCartPrices(ids);

  if (!ready) return <h1>Your cart</h1>;
  if (lines.length === 0) {
    return (
      <>
        <h1>Your cart</h1>
        <section aria-labelledby="empty-cart-title" className="notice">
          <h2 id="empty-cart-title">Nothing here yet</h2>
          <p>Your cart is empty.</p>
          <Link href="/" className="button button-primary">
            Start shopping
          </Link>
        </section>
      </>
    );
  }
  if (prices.data === undefined) return <><h1>Your cart</h1><p role="status">Loading prices</p></>;
  if (!prices.data.ok) {
    return (
      <>
        <h1>Your cart</h1>
        <p role="alert">{prices.data.message}</p>
      </>
    );
  }
  const priced = new Map(prices.data.items.map((item) => [item.id, item]));
  let total = 0;
  let allPriced = true;
  const rows = lines.map((line) => {
    const item = priced.get(line.listingId);
    if (item === undefined) allPriced = false;
    else total += item.priceCents * line.quantity;
    return { line, item };
  });
  return (
    <>
      <h1>Your cart</h1>
      <table className="listing-table">
        <caption>Items in your cart</caption>
        <thead>
          <tr>
            <th scope="col">Item</th>
            <th scope="col">Price</th>
            <th scope="col">Quantity</th>
            <th scope="col">Subtotal</th>
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ line, item }) => (
            <tr key={line.listingId}>
              <th scope="row" data-label="Item">
                {item === undefined ? <span>This item is no longer for sale</span> : <Link href={`/p/${item.id}`}>{item.title}</Link>}
              </th>
              <td data-label="Price">{item === undefined ? "" : formatPrice(item.priceCents)}</td>
              <td data-label="Quantity">{line.quantity}</td>
              <td data-label="Subtotal">{item === undefined ? "" : formatPrice(item.priceCents * line.quantity)}</td>
              <td data-label="Actions">
                <button type="button" className="button button-secondary" aria-label={`Remove ${item?.title ?? "this item"}`} onClick={() => removeLine(line.listingId)}>
                  Remove
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {allPriced ? (
        <>
          <p className="price">{`Total: ${formatPrice(total)}`}</p>
          <p className="muted">Demo payment, no card needed.</p>
          <Link href="/checkout" className="button button-primary">
            Checkout
          </Link>
        </>
      ) : (
        <p>Remove the items that are no longer for sale to check out.</p>
      )}
    </>
  );
}
