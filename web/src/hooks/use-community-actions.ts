"use client";

import { errorBodySchema } from "../../../contracts/errors";
import { messageSchema } from "../shared/lib/community-fields";
import type { Message, SendMessageInput } from "../shared/lib/marketplace-client";

export type SendMessageResult = { ok: true; message: Message } | { ok: false; message: string };

/** Shown for a network failure and for any answer that is not one of our error bodies. Never text from the answer. */
export const messagesUnavailableMessage = "Messages are not available right now. Try again later.";

async function send(input: SendMessageInput): Promise<SendMessageResult> {
  try {
    const response = await fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      credentials: "same-origin",
      cache: "no-store",
    });
    const json: unknown = await response.json();
    if (response.ok) {
      const parsed = messageSchema.safeParse(json);
      return parsed.success ? { ok: true, message: parsed.data } : { ok: false, message: messagesUnavailableMessage };
    }
    const refusal = errorBodySchema.safeParse(json);
    return { ok: false, message: refusal.success ? refusal.data.error.message : messagesUnavailableMessage };
  } catch {
    return { ok: false, message: messagesUnavailableMessage };
  }
}

/** Calls the web route handler of the message form (F-WEB-12). The message is saved by community, so the browser keeps no copy of it. */
export function useCommunityActions() {
  return { send };
}
