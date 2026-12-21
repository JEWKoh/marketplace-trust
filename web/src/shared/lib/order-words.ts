import type { Order } from "./marketplace-client";

/** The words a buyer or a seller sees for an order status (UIUX.md section 5). Published means confirmed for an order. */
export const orderStatusWords: Record<Order["status"], string> = {
  published: "Confirmed",
  pending: "Pending",
  held: "Under review",
  blocked: "Not confirmed",
};

/** One sentence under the status of a held or blocked order, so that it is never read as confirmed (F-WEB-22). */
export const orderStatusNotes: Partial<Record<Order["status"], string>> = {
  held: "This order is under review. It is not confirmed yet.",
  blocked: "This order was not confirmed.",
};

/** The day of an ISO time, in UTC, so that the server and the browser print the same text. */
export function dayOf(iso: string): string {
  return iso.slice(0, 10);
}
