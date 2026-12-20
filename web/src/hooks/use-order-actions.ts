"use client";

import { errorBodySchema } from "../../../contracts/errors";
import { order as orderSchema } from "../../../contracts/orders/order-fields";
import type { Order, PlaceOrderInput } from "../shared/lib/marketplace-client";

export type PlaceOrderResult = { ok: true; order: Order } | { ok: false; message: string };

/** Shown for a network failure and for any answer that is not one of our error bodies. Never text from the answer. */
export const ordersUnavailableMessage = "Orders are not available right now. Try again later.";

async function place(input: PlaceOrderInput): Promise<PlaceOrderResult> {
  try {
    const response = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      credentials: "same-origin",
      cache: "no-store",
    });
    const json: unknown = await response.json();
    if (response.ok) {
      const parsed = orderSchema.safeParse(json);
      return parsed.success ? { ok: true, order: parsed.data } : { ok: false, message: ordersUnavailableMessage };
    }
    const refusal = errorBodySchema.safeParse(json);
    return { ok: false, message: refusal.success ? refusal.data.error.message : ordersUnavailableMessage };
  } catch {
    return { ok: false, message: ordersUnavailableMessage };
  }
}

/** Calls the web route handler of checkout (F-WEB-14). The order is saved by orders, so the browser keeps no copy of it. */
export function useOrderActions() {
  return { place };
}
