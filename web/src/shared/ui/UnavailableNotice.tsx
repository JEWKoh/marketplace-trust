import type { ReactNode } from "react";

/** The error state for a part of the store that cannot be reached. No stack, token or upstream text (UIUX.md section 5). */
export function UnavailableNotice({ action }: { action?: ReactNode }) {
  return (
    <section aria-labelledby="unavailable-title" className="notice">
      <h1 id="unavailable-title">Not available</h1>
      <p>This part of the store is not available right now.</p>
      {action}
    </section>
  );
}
