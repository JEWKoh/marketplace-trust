import Link from "next/link";
import type { ReactNode } from "react";
import type { AccountState } from "../../../server/session";

/** What a visitor who is not signed in sees instead of the inbox. Community still checks the session itself (NF-SEC-03). */
export function signInPrompt(state: AccountState, heading: string): ReactNode {
  return (
    <>
      <h1>{heading}</h1>
      <p>
        {state.state === "unavailable" ? "Sign-in is not available right now. Try again later. " : "Sign in to see your messages. "}
        <Link href="/sign-in">Sign in</Link>
      </p>
    </>
  );
}
