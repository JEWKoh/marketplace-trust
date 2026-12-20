import { orderStatusWords } from "../lib/order-words";
import type { Order } from "../lib/marketplace-client";
import { AlertIcon, CheckIcon, FlagIcon, StopIcon } from "./Icons";

const shapes = {
  published: { className: "chip-allow", Icon: CheckIcon },
  pending: { className: "chip-flag", Icon: AlertIcon },
  held: { className: "chip-flag", Icon: FlagIcon },
  blocked: { className: "chip-block", Icon: StopIcon },
} as const;

/** The status in words first. The icon shape and the colour are extra signals (NF-A11Y-03). */
export function OrderStatusChip({ status }: { status: Order["status"] }) {
  const { className, Icon } = shapes[status];
  return (
    <span className={`chip ${className}`}>
      <Icon />
      <span>{orderStatusWords[status]}</span>
    </span>
  );
}
