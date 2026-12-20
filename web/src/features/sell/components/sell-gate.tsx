import Link from "next/link";
import type { ReactNode } from "react";
import type { AccountState } from "../../../server/session";
import { BecomeSellerPanel } from "../../account";

/**
 * What a visitor who is not a signed-in seller sees instead of a seller page. Returns null for a seller.
 * Who may really create or change a listing is decided by catalog (NF-SEC-03), not by this view.
 */
export function sellerGate(state: AccountState, heading: string, offer: "panel" | "link"): ReactNode | null {
  if (state.state === "signed-in" && state.account.role === "seller") return null;
  let body: ReactNode;
  if (state.state === "signed-in" && state.account.role === "buyer") {
    body =
      offer === "panel" ? (
        <>
          <p>A seller account can create listings. You can still buy as a seller.</p>
          <BecomeSellerPanel />
        </>
      ) : (
        <p>
          Only seller accounts have listings. <Link href="/become-seller">Become a seller</Link>
        </p>
      );
  } else if (state.state === "signed-in") {
    body = <p>Moderator accounts cannot sell.</p>;
  } else {
    body = (
      <p>
        {state.state === "unavailable" ? "Sign-in is not available right now. Try again later. " : "You need an account first. "}
        <Link href="/sign-in">Sign in</Link>
      </p>
    );
  }
  return (
    <>
      <h1>{heading}</h1>
      {body}
    </>
  );
}
