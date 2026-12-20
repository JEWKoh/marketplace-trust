"use client";

import { useState, type FormEvent } from "react";
import { fieldCaps } from "../../../shared/lib/limits";
import { ErrorSummary, type FieldProblem } from "../../../shared/ui/ErrorSummary";
import { TextField } from "../../../shared/ui/TextField";

type Values = { email: string; password: string };

const emailShape = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(values: Values): Partial<Record<keyof Values, string>> {
  const errors: Partial<Record<keyof Values, string>> = {};
  const email = values.email.trim();
  if (email === "") errors.email = "Enter your email address.";
  else if (email.length > fieldCaps.email || !emailShape.test(email)) errors.email = "Enter an email address like name@example.com.";
  if (values.password === "") errors.password = "Enter your password.";
  return errors;
}

/** Local form state only. The submit handler is given by the page. */
export function SignInForm({ onSubmit }: { onSubmit: (values: Values) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Partial<Record<keyof Values, string>>>({});
  const [attempt, setAttempt] = useState(0);

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const found = validate({ email, password });
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setAttempt((count) => count + 1);
      return;
    }
    onSubmit({ email: email.trim(), password });
  }

  const problems: FieldProblem[] = [];
  if (errors.email) problems.push({ fieldId: "sign-in-email", message: errors.email });
  if (errors.password) problems.push({ fieldId: "sign-in-password", message: errors.password });

  return (
    <form noValidate onSubmit={handleSubmit} className="form">
      <ErrorSummary problems={problems} attempt={attempt} />
      <TextField id="sign-in-email" label="Email" type="email" autoComplete="email" value={email} onChange={setEmail} error={errors.email} />
      <TextField id="sign-in-password" label="Password" type="password" autoComplete="current-password" value={password} onChange={setPassword} error={errors.password} />
      <button type="submit" className="button button-primary">
        Sign in
      </button>
    </form>
  );
}
