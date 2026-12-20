import { errorBodySchema } from "../errors.js";

/** The body of every non-2xx answer from every service. */
export const responseSchema = errorBodySchema;
