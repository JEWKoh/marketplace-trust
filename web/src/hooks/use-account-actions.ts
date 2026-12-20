"use client";

import { errorBodySchema } from "../../../contracts/errors";

export type ActionResult = { ok: true } | { ok: false; message: string };

/** Shown for a network failure and for any answer that is not one of our error bodies. Never text from the answer. */
export const unavailableMessage = "Sign-in is not available right now. Try again later.";

async function post(path: string, body?: unknown): Promise<ActionResult> {
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: "same-origin",
      cache: "no-store",
    });
    if (response.ok) return { ok: true };
    const refusal = errorBodySchema.safeParse(await response.json());
    return { ok: false, message: refusal.success ? refusal.data.error.message : unavailableMessage };
  } catch {
    return { ok: false, message: unavailableMessage };
  }
}

/**
 * Calls the web route handlers of the account feature (F-WEB-02). The session cookie is HttpOnly, so the browser
 * code never reads it: it only learns whether the call worked, and the page is then loaded again.
 */
export function useAccountActions() {
  return {
    signIn: (values: { email: string; password: string }) => post("/api/sign-in", values),
    signUp: (values: { name: string; email: string; password: string }) => post("/api/sign-up", values),
    signOut: () => post("/api/sign-out"),
    becomeSeller: () => post("/api/become-seller"),
  };
}

/** Loads a page again after a sign-in, sign-up, sign-out or role change, so that the server resolves the new session. */
export function reloadAt(path: string): void {
  window.location.assign(path);
}
