// The reading order rule of T-A11Y-003 (D-98). No Playwright import, so tests/unit can run it.
export interface FocusBox {
  top: number;
  height: number;
  left: number;
}

/** The vertical slack in px for a next box that is not in the same row. */
const rowTolerance = 4;

/**
 * True when focus moving from prev to next follows the visual order (D-98, D-100). Two boxes are in the same row when their
 * vertical ranges overlap, so a title that wraps to two lines in one card of a grid row does not split the row. In the same
 * row the next box must not be left of the previous one. Otherwise the next box must not be above the previous one by more
 * than the tolerance.
 */
export function followsVisually(prev: FocusBox, next: FocusBox): boolean {
  const prevBottom = prev.top + prev.height;
  const nextBottom = next.top + next.height;
  const sameRow = next.top < prevBottom && prev.top < nextBottom;
  if (sameRow) return next.left >= prev.left;
  return next.top >= prev.top - rowTolerance;
}
