import { z } from "zod";

const uuidSchema = z.uuid();

/** A URL parameter is untrusted (NF-ZT-08). Returns the id when it is a UUID, otherwise null. */
export function parseUuidParam(value: string): string | null {
  const parsed = uuidSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
