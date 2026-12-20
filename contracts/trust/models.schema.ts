import { z } from "zod";

/** GET /v1/models. Names, versions and hashes only. There is no request body. */
export const responseSchema = z.strictObject({
  models: z.array(
    z.strictObject({
      name: z.string().min(1).max(40),
      version: z.string().min(1).max(40),
      sha256: z.string().regex(/^[0-9a-f]{64}$/),
    }),
  ),
});
