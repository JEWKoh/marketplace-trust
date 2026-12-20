"use client";

import { useState, type FormEvent } from "react";
import { accountCaps, fieldCaps } from "../../../shared/lib/limits";
import { ErrorSummary, type FieldProblem } from "../../../shared/ui/ErrorSummary";
import { TextField } from "../../../shared/ui/TextField";
import { ServerError } from "./ServerError";

type Values = { name: string; email: string; password: string };

const emailShape = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(values: Values): Partial<Record<keyof Values, string>> {
  const errors: Partial<Record<keyof Values, string>> = {};
  const name = values.name.trim();
  if (name === "") errors.name = "Enter your name.";
  else if (name.length > accountCaps.name) errors.name = `Use at most ${accountCaps.name} characters.`;
  const email = values.email.trim();
  if (email === "") errors.email = "Enter your email address.";
  else if (email.length > fieldCaps.email || !emailShape.test(email)) errors.email = "Enter an email address like name@example.com.";
  if (values.password === "") errors.password = "Enter a password.";
  else if (values.password.length < accountCaps.passwordMin) errors.password = `Use at least ${accountCaps.passwordMin} characters.`;
  else if (values.password.length > accountCaps.passwordMax) errors.password = `Use at most ${accountCaps.passwordMax} characters.`;
  return errors;
}

/** Local form state only. The submit handler is given by the page. */
export function SignUpForm({ onSubmit, serverError, pending = false }: { onSubmit: (values: Values) => void; serverError?: string; pending?: boolean }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Partial<Record<keyof Values, string>>>({});
  const [attempt, setAttempt] = useState(0);

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const found = validate({ name, email, password });
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setAttempt((count) => count + 1);
      return;
    }
    onSubmit({ name: name.trim(), email: email.trim(), password });
  }

  const problems: FieldProblem[] = [];
  if (errors.name) problems.push({ fieldId: "sign-up-name", message: errors.name });
  if (errors.email) problems.push({ fieldId: "sign-up-email", message: errors.email });
  if (errors.password) problems.push({ fieldId: "sign-up-password", message: errors.password });

  return (
    <form noValidate onSubmit={handleSubmit} className="form">
      <ErrorSummary problems={problems} attempt={attempt} />
      {serverError ? <ServerError message={serverError} /> : null}
      <TextField id="sign-up-name" label="Name" autoComplete="name" value={name} onChange={setName} error={errors.name} />
      <TextField id="sign-up-email" label="Email" type="email" autoComplete="email" value={email} onChange={setEmail} error={errors.email} />
      <TextField
        id="sign-up-password"
        label="Password"
        type="password"
        autoComplete="new-password"
        helper={`At least ${accountCaps.passwordMin} characters.`}
        value={password}
        onChange={setPassword}
        error={errors.password}
      />
      <button type="submit" className="button button-primary" disabled={pending}>
        Create account
      </button>
    </form>
  );
}
