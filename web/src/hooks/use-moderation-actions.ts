"use client";

import { errorBodySchema } from "../../../contracts/errors";
import { queueItem } from "../../../contracts/moderation/queue-fields";
import type { QueueItem } from "../shared/lib/marketplace-client";

export type DecideInput = { itemId: string; decision: "approve" | "reject"; note?: string };
export type DecideResult = { ok: true; item: QueueItem } | { ok: false; message: string };

/** Shown for a network failure and for any answer that is not one of our error bodies. Never text from the answer. */
export const decisionUnavailableMessage = "The change could not be applied. The item is still open.";

async function decide(input: DecideInput): Promise<DecideResult> {
  try {
    const response = await fetch("/api/moderation/decision", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      credentials: "same-origin",
      cache: "no-store",
    });
    const json: unknown = await response.json();
    if (response.ok) {
      const parsed = queueItem.safeParse(json);
      return parsed.success ? { ok: true, item: parsed.data } : { ok: false, message: decisionUnavailableMessage };
    }
    const refusal = errorBodySchema.safeParse(json);
    return { ok: false, message: refusal.success ? refusal.data.error.message : decisionUnavailableMessage };
  } catch {
    return { ok: false, message: decisionUnavailableMessage };
  }
}

/** Calls the web route handler of the moderator decision (F-WEB-10). The decision is made by moderation, so the browser keeps no copy of it. */
export function useModerationActions() {
  return { decide };
}
