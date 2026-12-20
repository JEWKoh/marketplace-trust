import type { ListingDetail } from "../lib/marketplace-client";
import { statusWords } from "../lib/listing-words";
import { AlertIcon, CheckIcon, FlagIcon, StopIcon } from "./Icons";

const shapes = {
  published: { className: "chip-allow", Icon: CheckIcon },
  pending: { className: "chip-flag", Icon: AlertIcon },
  held: { className: "chip-flag", Icon: FlagIcon },
  blocked: { className: "chip-block", Icon: StopIcon },
} as const;

/** The status in words first. The icon shape and the colour are extra signals (NF-A11Y-03). Owners only. */
export function ListingStatusChip({ status }: { status: ListingDetail["status"] }) {
  const { className, Icon } = shapes[status];
  return (
    <span className={`chip ${className}`}>
      <Icon />
      <span>{statusWords[status]}</span>
    </span>
  );
}
