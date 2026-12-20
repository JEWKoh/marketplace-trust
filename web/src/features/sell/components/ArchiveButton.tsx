"use client";

import { useState } from "react";
import { useListingActions } from "../../../hooks/use-listing-actions";
import { reloadAt } from "../../../hooks/use-account-actions";

/** Archives one listing through the web route and loads the dashboard again. The accessible name says which listing. */
export function ArchiveButton({ id, title, onDone = () => reloadAt("/dashboard") }: { id: string; title: string; onDone?: () => void }) {
  const actions = useListingActions();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  async function archive(): Promise<void> {
    setPending(true);
    setError(undefined);
    const result = await actions.archive(id);
    setPending(false);
    if (result.ok) onDone();
    else setError(result.message);
  }

  return (
    <>
      <button type="button" className="button button-secondary" aria-label={`Archive ${title}`} disabled={pending} onClick={() => void archive()}>
        Archive
      </button>
      {error ? (
        <p role="alert" className="form-error">
          {error}
        </p>
      ) : null}
    </>
  );
}
