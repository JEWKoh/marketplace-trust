"use client";

import Link from "next/link";
import { useState } from "react";
import { useListingActions } from "../../../hooks/use-listing-actions";
import { holdReasonWords, statusWords } from "../../../shared/lib/listing-words";
import type { ListingDetail, Pictures } from "../../../shared/lib/marketplace-client";
import { useAnnounce } from "../../../shared/ui/StatusRegion";
import { SellForm, type ListingFields } from "./SellForm";

type Props = {
  categories: readonly { slug: string; name: string }[];
  pictures: Pictures["pictures"];
  /** Present when an existing listing is edited. */
  editing?: { id: string; initial: ListingFields };
};

/** The sell and edit form wired to the web routes. After a save it shows the status of the listing in words. */
export function SellPanel({ categories, pictures, editing }: Props) {
  const actions = useListingActions();
  const announce = useAnnounce();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState<ListingDetail>();

  async function submit(fields: ListingFields): Promise<void> {
    setPending(true);
    setError(undefined);
    const result = editing === undefined ? await actions.create(fields) : await actions.update(editing.id, fields);
    setPending(false);
    if (result.ok) {
      setSaved(result.listing);
      announce(`Your listing was saved. Status: ${statusWords[result.listing.status]}.`);
    } else setError(result.message);
  }

  if (saved !== undefined) {
    const reason = holdReasonWords(saved.holdReason);
    return (
      <section aria-labelledby="saved-title" className="notice">
        <h2 id="saved-title">Your listing was saved</h2>
        <p>{saved.title}</p>
        <p>{`Status: ${statusWords[saved.status]}`}</p>
        {reason === null ? null : <p>{reason}</p>}
        <Link href="/dashboard" className="button button-primary">
          View your listings
        </Link>
      </section>
    );
  }

  return (
    <SellForm
      categories={categories}
      pictures={pictures}
      initial={editing?.initial}
      submitLabel={editing === undefined ? "Create listing" : "Save changes"}
      serverError={error}
      pending={pending}
      onSubmit={(fields) => void submit(fields)}
    />
  );
}
