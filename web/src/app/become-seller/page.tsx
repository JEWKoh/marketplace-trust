import type { Metadata } from "next";
import Link from "next/link";
import { BecomeSellerPanel } from "../../features/account";
import { getAccountState } from "../../server/session";

export const metadata: Metadata = { title: "Become a seller" };

export default async function BecomeSellerPage() {
  const state = await getAccountState();
  return (
    <>
      <h1>Become a seller</h1>
      {state.state === "signed-in" ? (
        state.account.role === "buyer" ? (
          <>
            <p>A seller account can create listings. You can still buy as a seller.</p>
            <BecomeSellerPanel />
          </>
        ) : state.account.role === "seller" ? (
          <p>
            Your account is already a seller account. <Link href="/sell">Create a listing</Link>
          </p>
        ) : (
          <p>Moderator accounts cannot become seller accounts.</p>
        )
      ) : (
        <p>
          {state.state === "unavailable" ? "Sign-in is not available right now. Try again later. " : "You need an account first. "}
          <Link href="/sign-in">Sign in</Link>
        </p>
      )}
    </>
  );
}
