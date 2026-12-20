import { z } from "zod";

/** GET /health on every service. No token, no request body, and nothing else in the answer. */
export const responseSchema = z.strictObject({ status: z.literal("ok") });
