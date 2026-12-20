import type { Metadata } from "next";
import Link from "next/link";
import { SignUpPanel } from "../../features/account";
import { getAccountState, isIdentityUp } from "../../server/session";

export const metadata: Metadata = { title: "Create an account" };

export default async function SignUpPage() {
  const [state, up] = await Promise.all([getAccountState(), isIdentityUp()]);
  return (
    <>
      <h1>Create an account</h1>
      {state.state === "signed-in" ? (
        <p>
          {`You are signed in as ${state.account.displayName}.`} <Link href="/">Go to the home page</Link>
        </p>
      ) : up ? (
        <SignUpPanel />
      ) : (
        <section aria-labelledby="sign-up-unavailable" className="notice">
          <h2 id="sign-up-unavailable">Sign-up is unavailable</h2>
          <p>Sign-in is not available right now. Try again later.</p>
          <Link href="/sign-up" className="button button-secondary">
            Try again
          </Link>
        </section>
      )}
    </>
  );
}
