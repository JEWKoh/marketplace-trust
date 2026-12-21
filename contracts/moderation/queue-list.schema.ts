import { z } from "zod";
import { pageQueryField, queueItem } from "./queue-fields.js";

/** GET /v1/queue. Web with a moderator session. Open items, normal priority first, then low, oldest first, 20 per page. */
export const requestSchema = z.strictObject({ page: pageQueryField.optional() });

export const responseSchema = z.strictObject({
  items: z.array(queueItem).max(20),
  page: z.number().int().min(1),
  pageSize: z.literal(20),
  total: z.number().int().min(0),
});
