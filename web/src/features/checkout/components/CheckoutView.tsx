import Link from "next/link";
import type { AccountState } from "../../../server/session";
import { CheckoutForm } from "./CheckoutForm";

/** The checkout page (F-WEB-14). Orders decides who may order (NF-SEC-03). This view only keeps a signed-out visitor from a form that cannot work. */
export function CheckoutView({ state }: { state: AccountState }) {
  if (state.state !== "signed-in") {
    return (
      <>
        <h1>Checkout</h1>
        <p>
          {state.state === "unavailable" ? "Sign-in is not available right now. Try again later. " : "Sign in to place an order. "}
          <Link href="/sign-in">Sign in</Link>
        </p>
      </>
    );
  }
  return (
    <>
      <h1>Checkout</h1>
      <CheckoutForm />
    </>
  );
}
