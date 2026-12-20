"use client";

import Link from "next/link";
import { useState } from "react";
import { reloadAt, useAccountActions } from "../../../hooks/use-account-actions";
import { SignUpForm } from "./SignUpForm";

/** The sign-up form wired to the web route. onDone runs after identity created the account and its session. */
export function SignUpPanel({ onDone = () => reloadAt("/") }: { onDone?: () => void }) {
  const actions = useAccountActions();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  async function submit(values: { name: string; email: string; password: string }): Promise<void> {
    setPending(true);
    setError(undefined);
    const result = await actions.signUp(values);
    setPending(false);
    if (result.ok) onDone();
    else setError(result.message);
  }

  return (
    <>
      <SignUpForm onSubmit={(values) => void submit(values)} serverError={error} pending={pending} />
      <p>
        Already have an account? <Link href="/sign-in">Sign in</Link>
      </p>
    </>
  );
}
