"use client";

import { useState } from "react";
import { reloadAt, useAccountActions } from "../../../hooks/use-account-actions";
import { ServerError } from "./ServerError";

/** One button that asks identity to make the signed-in buyer a seller. */
export function BecomeSellerPanel({ onDone = () => reloadAt("/become-seller") }: { onDone?: () => void }) {
  const actions = useAccountActions();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  async function submit(): Promise<void> {
    setPending(true);
    setError(undefined);
    const result = await actions.becomeSeller();
    setPending(false);
    if (result.ok) onDone();
    else setError(result.message);
  }

  return (
    <div className="form">
      {error ? <ServerError message={error} /> : null}
      <button type="button" className="button button-primary" disabled={pending} onClick={() => void submit()}>
        Become a seller
      </button>
    </div>
  );
}
