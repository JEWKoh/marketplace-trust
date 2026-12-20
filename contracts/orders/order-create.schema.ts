import { z } from "zod";
import { addressFields, order, quantityField } from "./order-fields.js";

/**
 * POST /v1/orders. The server reads prices from catalog and computes the total, so no price, total, buyer or
 * seller field is allowed. The payment step takes the method demo and nothing else (F-ORD-02).
 */
export const requestSchema = z
  .strictObject({
    lines: z.array(z.strictObject({ listingId: z.uuid(), quantity: quantityField })).min(1).max(10),
    address: z.strictObject(addressFields),
    payment: z.strictObject({ method: z.literal("demo") }),
  })
  .refine((body) => new Set(body.lines.map((line) => line.listingId)).size === body.lines.length);

export const responseSchema = order;
