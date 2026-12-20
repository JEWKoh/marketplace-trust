import type { Order } from "./marketplace-client";

/** The words a buyer or a seller sees for an order status (UIUX.md section 5). Published means confirmed for an order. */
export const orderStatusWords: Record<Order["status"], string> = {
  published: "Confirmed",
  pending: "Pending",
  held: "Under review",
  blocked: "Not confirmed",
};

/** The day of an ISO time, in UTC, so that the server and the browser print the same text. */
export function dayOf(iso: string): string {
  return iso.slice(0, 10);
}
