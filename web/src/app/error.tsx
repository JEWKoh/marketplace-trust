"use client";

import { UnavailableNotice } from "../shared/ui/UnavailableNotice";

/** Shows a fixed message. The error itself (which may hold upstream text) is never rendered. */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <UnavailableNotice
      action={
        <button type="button" className="button button-primary" onClick={reset}>
          Retry
        </button>
      }
    />
  );
}
