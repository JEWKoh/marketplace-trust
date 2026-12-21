import type { Message } from "./marketplace-client";

/** The words a participant sees for the status of a message (UIUX.md section 5). The hold reason is never shown. */
export const messageStatusWords: Record<Message["status"], string> = {
  published: "Sent",
  pending: "Pending",
  held: "Under review",
  blocked: "Not sent",
};
