import { AlertIcon } from "./Icons";

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly { value: string; label: string }[];
  error?: string;
};

/** A native select with a visible label, required in text, and an error linked with aria-describedby (NF-A11Y-03). */
export function SelectField({ id, label, value, onChange, options, error }: Props) {
  const errorId = `${id}-error`;
  return (
    <div className="field">
      <label htmlFor={id}>
        {label} <span className="required-note">(required)</span>
      </label>
      <select id={id} name={id} value={value} aria-required aria-invalid={error ? true : undefined} aria-describedby={error ? errorId : undefined} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error ? (
        <p id={errorId} className="field-error">
          <AlertIcon />
          <span>{`Error: ${error}`}</span>
        </p>
      ) : null}
    </div>
  );
}
