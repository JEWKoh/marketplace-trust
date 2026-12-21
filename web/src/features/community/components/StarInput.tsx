"use client";

import { useRef, type KeyboardEvent } from "react";

const stars = [1, 2, 3, 4, 5] as const;

type Props = { id: string; value: number; onChange: (value: number) => void; invalid?: boolean };

/**
 * The star control (F-WEB-18). A radio group: the arrow keys change the rating, the new rating is announced in a status
 * region, and only the chosen star is in the tab order. The rating is also in the label of each star, not only in its look.
 */
export function StarInput({ id, value, onChange, invalid = false }: Props) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  function move(event: KeyboardEvent<HTMLButtonElement>): void {
    const delta = event.key === "ArrowRight" || event.key === "ArrowUp" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowDown" ? -1 : 0;
    if (delta === 0) return;
    event.preventDefault();
    const next = Math.min(5, Math.max(1, value + delta));
    if (next === value) return;
    onChange(next);
    refs.current[next - 1]?.focus();
  }

  return (
    <div>
      <div role="radiogroup" aria-label="Stars" id={id} aria-invalid={invalid ? true : undefined} className="star-input">
        {stars.map((star) => (
          <button
            key={star}
            type="button"
            role="radio"
            aria-checked={value === star}
            aria-label={`${star} ${star === 1 ? "star" : "stars"}`}
            tabIndex={value === star || (value === 0 && star === 1) ? 0 : -1}
            ref={(element) => {
              refs.current[star - 1] = element;
            }}
            className={`star${star <= value ? " star-on" : ""}`}
            onClick={() => onChange(star)}
            onKeyDown={move}
          >
            <span aria-hidden="true">{star <= value ? "\u2605" : "\u2606"}</span>
          </button>
        ))}
      </div>
      <p role="status" className="visually-hidden">
        {value === 0 ? "" : `${value} of 5 stars`}
      </p>
    </div>
  );
}
