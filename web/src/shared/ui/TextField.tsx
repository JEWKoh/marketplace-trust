import { AlertIcon } from "./Icons";

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  helper?: string;
  type?: "text" | "email" | "password";
  autoComplete?: string;
  inputMode?: "text" | "decimal";
  multiline?: boolean;
};

/** A visible label above the field, helper text and an error linked with aria-describedby (NF-A11Y-03). Required fields say so in text. */
export function TextField({ id, label, value, onChange, error, helper, type = "text", autoComplete, inputMode, multiline = false }: Props) {
  const helperId = `${id}-helper`;
  const errorId = `${id}-error`;
  const describedBy = [helper ? helperId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;
  const shared = { id, name: id, value, autoComplete, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined, "aria-required": true } as const;
  return (
    <div className="field">
      <label htmlFor={id}>
        {label} <span className="required-note">(required)</span>
      </label>
      {helper ? (
        <p id={helperId} className="helper">
          {helper}
        </p>
      ) : null}
      {multiline ? (
        <textarea {...shared} rows={5} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <input {...shared} type={type} inputMode={inputMode} onChange={(event) => onChange(event.target.value)} />
      )}
      {error ? (
        <p id={errorId} className="field-error">
          <AlertIcon />
          <span>{`Error: ${error}`}</span>
        </p>
      ) : null}
    </div>
  );
}
