import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import type { ClientResult } from "../lib/marketplace-client";
import { UnavailableNotice } from "./UnavailableNotice";

/**
 * What a page shows when a service call did not give data. A listing that may not be seen is the not-found
 * page (UIUX.md section 5). Anything else is the error state with a retry link, with no upstream text.
 */
export function problemView(result: Exclude<ClientResult<unknown>, { kind: "ok" }>, retryHref: string): ReactNode {
  if (result.kind === "error" && result.error.code === "E_NOT_FOUND") notFound();
  if (result.kind === "error" && result.error.code === "E_RATE_LIMIT") {
    return (
      <section className="notice">
        <h1>Too many attempts</h1>
        <p>{result.error.message}</p>
      </section>
    );
  }
  return (
    <UnavailableNotice
      action={
        <Link href={retryHref} className="button button-primary">
          Retry
        </Link>
      }
    />
  );
}
