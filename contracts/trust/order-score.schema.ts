import { z } from "zod";

/** Reason codes returned by trust for orders (SPEC.md section 5.6). */
export const orderReasonPattern = /^(none|fraud_cost_threshold|fraud_high)$/;

const probability = z.number().min(0).max(1);

/** POST /v1/orders/score. Seven numeric features (SPEC.md section 8). */
export const requestSchema = z.strictObject({
  order_total_cents: z.number().int().min(0).max(100000000),
  item_count: z.number().int().min(1).max(10),
  max_quantity: z.number().int().min(1).max(10),
  account_age_days: z.number().int().min(0).max(36500),
  orders_last_24h: z.number().int().min(0).max(1000),
  hour_utc: z.number().int().min(0).max(23),
  country_changed: z.number().int().min(0).max(1),
});

export const responseSchema = z.strictObject({
  score: probability,
  decision: z.enum(["allow", "flag", "block"]),
  reason: z.string().regex(orderReasonPattern),
  thresholds: z.strictObject({ flag: probability, block: probability }),
});
