import { z } from "zod";

/** POST /v1/sign-out has no body. The session cookie travels in X-User-Cookie. The answer is an empty object. */
export const responseSchema = z.strictObject({});
