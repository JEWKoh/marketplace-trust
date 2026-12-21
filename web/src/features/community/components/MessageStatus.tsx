import type { Message } from "../../../shared/lib/marketplace-client";
import { messageStatusWords } from "../../../shared/lib/message-words";
import { AlertIcon, CheckIcon, FlagIcon, StopIcon } from "../../../shared/ui/Icons";

const shapes = {
  published: { className: "chip-allow", Icon: CheckIcon },
  pending: { className: "chip-flag", Icon: AlertIcon },
  held: { className: "chip-flag", Icon: FlagIcon },
  blocked: { className: "chip-block", Icon: StopIcon },
} as const;

/** The status of a message in words first. The icon shape and the colour are extra signals (NF-A11Y-03). */
export function MessageStatus({ status }: { status: Message["status"] }) {
  const { className, Icon } = shapes[status];
  return (
    <span className={`chip ${className}`}>
      <Icon />
      <span>{messageStatusWords[status]}</span>
    </span>
  );
}
