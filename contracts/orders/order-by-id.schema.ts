import { order } from "./order-fields.js";

/** GET /v1/orders/{id}. Only the buyer who placed the order can read it. */
export const responseSchema = order;
