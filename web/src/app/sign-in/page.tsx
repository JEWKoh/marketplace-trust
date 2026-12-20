import type { Metadata } from "next";
import Link from "next/link";
import { SignInPanel } from "../../features/account";
import { getAccountState, isIdentityUp } from "../../server/session";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage() {
  const [state, up] = await Promise.all([getAccountState(), isIdentityUp()]);
  return (
    <>
      <h1>Sign in</h1>
      {state.state === "signed-in" ? (
        <p>
          {`You are signed in as ${state.account.displayName}.`} <Link href="/">Go to the home page</Link>
        </p>
      ) : up ? (
        <SignInPanel />
      ) : (
        <section aria-labelledby="sign-in-unavailable" className="notice">
          <h2 id="sign-in-unavailable">Sign-in is unavailable</h2>
          <p>Sign-in is not available right now. Try again later.</p>
          <Link href="/sign-in" className="button button-secondary">
            Try again
          </Link>
        </section>
      )}
    </>
  );
}
