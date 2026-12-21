// The reading order rule of T-A11Y-003 (D-98). No Playwright import, so tests/unit can run it.
export interface FocusBox {
  top: number;
  height: number;
  left: number;
}

/** The sideways and vertical slack in px: stops closer than this in height count as one row. */
const rowTolerance = 4;

/** The vertical centre of a box. Controls of different heights in one centred flex row share a centre and not a top. */
function centre(box: FocusBox): number {
  return box.top + box.height / 2;
}

/**
 * True when focus moving from prev to next follows the visual order: next is not above the previous stop by more than a row,
 * and it is either on a lower row or on the same row and not left of the previous stop. Rows are told apart by the vertical
 * centres of the boxes, so a 50 px field next to a 44 px link in one row is one row (the tops differ by 3 px).
 */
export function followsVisually(prev: FocusBox, next: FocusBox): boolean {
  const nextCentre = centre(next);
  const prevCentre = centre(prev);
  return nextCentre > prevCentre - rowTolerance && (nextCentre > prevCentre + rowTolerance || next.left >= prev.left);
}
