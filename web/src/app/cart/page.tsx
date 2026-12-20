import type { Metadata } from "next";
import { CartView } from "../../features/cart";

export const metadata: Metadata = { title: "Your cart" };

export default function CartPage() {
  return <CartView />;
}
