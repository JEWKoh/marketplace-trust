import { z } from "zod";
import { orderStatus } from "./order-fields.js";

/** PATCH /internal/v1/orders/{id}/status. Moderation only. Only published or blocked, and nothing else in the body. */
export const requestSchema = z.strictObject({ status: z.enum(["published", "blocked"]) });

export const responseSchema = z.strictObject({
  id: z.uuid(),
  status: orderStatus,
  holdReason: z.string().min(1).max(60).nullable(),
});
