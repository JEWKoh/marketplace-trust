"use client";

import Link from "next/link";
import { useState } from "react";
import { reloadAt, useAccountActions } from "../../../hooks/use-account-actions";
import { SignInForm } from "./SignInForm";

/** The sign-in form wired to the web route. onDone runs after identity accepted the sign-in. */
export function SignInPanel({ onDone = () => reloadAt("/") }: { onDone?: () => void }) {
  const actions = useAccountActions();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  async function submit(values: { email: string; password: string }): Promise<void> {
    setPending(true);
    setError(undefined);
    const result = await actions.signIn(values);
    setPending(false);
    if (result.ok) onDone();
    else setError(result.message);
  }

  return (
    <>
      <SignInForm onSubmit={(values) => void submit(values)} serverError={error} pending={pending} />
      <p>
        No account yet? <Link href="/sign-up">Create an account</Link>
      </p>
    </>
  );
}
