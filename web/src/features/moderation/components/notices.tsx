import Link from "next/link";
import type { ReactNode } from "react";
import type { AccountState } from "../../../server/session";

/** What a visitor who is not signed in sees instead of the page. Moderation still checks the session itself (NF-ZT-11). */
export function signInNotice(state: AccountState, heading: string): ReactNode {
  return (
    <>
      <h1>{heading}</h1>
      <p>
        {state.state === "unavailable" ? "Sign-in is not available right now. Try again later. " : "Sign in to open this page. "}
        <Link href="/sign-in">Sign in</Link>
      </p>
    </>
  );
}

/** UIUX.md section 5. The page is only a convenience: moderation refuses a non-moderator whatever is shown here (NF-ZT-11). */
export function forbiddenNotice(heading: string): ReactNode {
  return (
    <section className="notice">
      <h1>{heading}</h1>
      <p>You do not have access to this page.</p>
      <Link href="/" className="button button-primary">
        Home
      </Link>
    </section>
  );
}
