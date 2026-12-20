import { CheckIcon, FlagIcon, StopIcon } from "./Icons";

const decisions = {
  allow: { word: "Allow", Icon: CheckIcon },
  flag: { word: "Flag", Icon: FlagIcon },
  block: { word: "Block", Icon: StopIcon },
} as const;

/** The decision is a word first. Colour and the icon shape are extra signals (NF-A11Y-03). */
export function DecisionChip({ decision }: { decision: keyof typeof decisions }) {
  const { word, Icon } = decisions[decision];
  return (
    <span className={`chip chip-${decision}`} data-decision={decision}>
      <Icon />
      <span>{word}</span>
    </span>
  );
}
