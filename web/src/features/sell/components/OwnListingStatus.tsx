"use client";

import { useListingStatus, type ItemStatus } from "../../../hooks/use-listing-status";
import { holdReasonWords } from "../../../shared/lib/listing-words";
import { ListingStatusChip } from "../../../shared/ui/ListingStatusChip";

type Props = { id: string } & ItemStatus;

function StatusWords({ status, holdReason }: ItemStatus) {
  const reason = holdReasonWords(holdReason);
  return (
    <>
      <ListingStatusChip status={status} />
      {reason === null ? null : <p className="muted">{reason}</p>}
    </>
  );
}

/** A pending listing is read again every 5 seconds. The reading stops when the status changes (F-WEB-11). */
function PendingStatus({ id, status, holdReason }: Props) {
  const { data } = useListingStatus(id, { status, holdReason });
  return <StatusWords status={data.status} holdReason={data.holdReason} />;
}

/**
 * The status of an own listing in words with its short reason (F-WEB-11). Only a pending listing is polled. Any other
 * status is final for the page, so it needs no query.
 */
export function OwnListingStatus({ id, status, holdReason }: Props) {
  return status === "pending" ? <PendingStatus id={id} status={status} holdReason={holdReason} /> : <StatusWords status={status} holdReason={holdReason} />;
}
