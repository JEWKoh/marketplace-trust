"use client";

import { useRef, type KeyboardEvent } from "react";
import { pictureName } from "../../../shared/lib/listing-words";
import { AlertIcon, CheckIcon } from "../../../shared/ui/Icons";

type Props = {
  pictures: readonly { key: string; alt: string }[];
  value: string;
  onChange: (key: string) => void;
  error?: string;
};

/**
 * A radio group of the built-in pictures. Arrow keys move the selection, Enter selects, and only the selected
 * picture (or the first when none is selected) is in the tab order (UIUX.md section 3). No dragging is needed.
 */
export function PicturePicker({ pictures, value, onChange, error }: Props) {
  const radios = useRef<(HTMLInputElement | null)[]>([]);
  const selected = pictures.findIndex((picture) => picture.key === value);
  const stop = selected === -1 ? 0 : selected;

  function move(index: number, step: number): void {
    const next = (index + step + pictures.length) % pictures.length;
    const target = pictures[next];
    if (target === undefined) return;
    onChange(target.key);
    radios.current[next]?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>, index: number): void {
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      move(index, 1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      move(index, -1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const current = pictures[index];
      if (current !== undefined) onChange(current.key);
    }
  }

  return (
    <div className="field" id="sell-picture" tabIndex={-1}>
      <p className="label">
        <span id="picture-label">Picture</span> <span className="required-note">(required)</span>
      </p>
      <div role="radiogroup" aria-labelledby="picture-label" aria-describedby={error ? "sell-picture-error" : undefined} className="picture-picker">
        {pictures.map((picture, index) => (
          <label key={picture.key} className={`picture-option${picture.key === value ? " is-selected" : ""}`}>
            <input
              type="radio"
              name="picture"
              value={picture.key}
              checked={picture.key === value}
              tabIndex={index === stop ? 0 : -1}
              ref={(element) => {
                radios.current[index] = element;
              }}
              onChange={() => onChange(picture.key)}
              onKeyDown={(event) => handleKeyDown(event, index)}
            />
            <img src={`/pictures/${picture.key}.svg`} alt="" width={80} height={60} />
            <span>{pictureName(picture.key)}</span>
            {picture.key === value ? <CheckIcon /> : null}
          </label>
        ))}
      </div>
      {error ? (
        <p id="sell-picture-error" className="field-error">
          <AlertIcon />
          <span>{`Error: ${error}`}</span>
        </p>
      ) : null}
    </div>
  );
}
