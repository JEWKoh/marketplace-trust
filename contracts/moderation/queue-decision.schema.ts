import { z } from "zod";
import { queueItem } from "./queue-fields.js";

/** POST /v1/queue/{id}/decision. Web with a moderator session. The actor is the session user, never a field. */
export const requestSchema = z.strictObject({ decision: z.enum(["approve", "reject"]), note: z.string().max(500).optional() });

export const responseSchema = queueItem;
