import type { Metadata } from "next";
import { CheckoutView } from "../../features/checkout";
import { getAccountState } from "../../server/session";

export const metadata: Metadata = { title: "Checkout" };

export default async function CheckoutPage() {
  return CheckoutView({ state: await getAccountState() });
}
