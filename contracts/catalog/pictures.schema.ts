import { z } from "zod";
import { pictureKeyField } from "./listing-fields.js";

/** GET /v1/pictures. The 12 built-in pictures with alt text. */
export const responseSchema = z.strictObject({
  pictures: z.array(z.strictObject({ key: pictureKeyField, alt: z.string().min(1).max(120) })).length(12),
});
