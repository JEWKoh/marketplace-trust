"use client";

import { errorBodySchema } from "../../../contracts/errors";
import { messageSchema, reviewSchema } from "../shared/lib/community-fields";
import type { CreateReviewInput, Message, Review, SendMessageInput } from "../shared/lib/marketplace-client";

export type SendMessageResult = { ok: true; message: Message } | { ok: false; message: string };
export type SendReviewResult = { ok: true; review: Review } | { ok: false; message: string };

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

/** Shown for a network failure and for any answer that is not one of our error bodies, on the review form. */
export const reviewsUnavailableMessage = "Reviews are not available right now. Try again later.";

async function sendReview(input: CreateReviewInput): Promise<SendReviewResult> {
  try {
    const response = await fetch("/api/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      credentials: "same-origin",
      cache: "no-store",
    });
    const json: unknown = await response.json();
    if (response.ok) {
      const parsed = reviewSchema.safeParse(json);
      return parsed.success ? { ok: true, review: parsed.data } : { ok: false, message: reviewsUnavailableMessage };
    }
    const refusal = errorBodySchema.safeParse(json);
    return { ok: false, message: refusal.success ? refusal.data.error.message : reviewsUnavailableMessage };
  } catch {
    return { ok: false, message: reviewsUnavailableMessage };
  }
}

/** Calls the web route handlers of the message form (F-WEB-12) and the review form (F-WEB-18) (F-WEB-12). The message is saved by community, so the browser keeps no copy of it. */
export function useCommunityActions() {
  return { send, sendReview };
}
