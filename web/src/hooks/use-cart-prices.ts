"use client";

import { useQuery } from "@tanstack/react-query";
import { cartPricesSchema, type CartPrices } from "../shared/lib/cart-prices";
import { queryKeys } from "./query-keys";

export type CartPricesResult = { ok: true; items: CartPrices["items"] } | { ok: false; message: string };

/** Shown for a network failure and for any answer that is not one of our bodies. Never text from the answer. */
export const pricesUnavailableMessage = "The prices are not available right now. Try again later.";

async function load(ids: string[]): Promise<CartPricesResult> {
  try {
    const response = await fetch(`/api/cart-prices?ids=${ids.join(",")}`, { credentials: "same-origin", cache: "no-store" });
    if (response.ok) {
      const parsed = cartPricesSchema.safeParse(await response.json());
      return parsed.success ? { ok: true, items: parsed.data.items } : { ok: false, message: pricesUnavailableMessage };
    }
    return { ok: false, message: pricesUnavailableMessage };
  } catch {
    return { ok: false, message: pricesUnavailableMessage };
  }
}

/** The catalog titles and prices of the listings in the cart. The browser keeps ids and quantities only. */
export function useCartPrices(ids: string[]) {
  return useQuery({ queryKey: queryKeys.cartPrices.one(ids.join(",")), queryFn: () => load(ids), enabled: ids.length > 0 });
}
