import { createHash, timingSafeEqual } from "node:crypto";
import { callers, type Caller } from "../config/env.js";

function digest(text: string): Buffer {
  return createHash("sha256").update(text).digest();
}

/**
 * Finds which service sent the bearer token. Every token is compared in constant time and the loop never
 * stops early, so the time does not tell which token was close (NF-ZT-01).
 */
export function authenticate(header: string | undefined, tokens: Record<Caller, string>): Caller | null {
  const match = /^Bearer (\S+)$/.exec(header ?? "");
  const presented = digest(match?.[1] ?? "");
  let found: Caller | null = null;
  for (const caller of callers) {
    const same = timingSafeEqual(presented, digest(tokens[caller]));
    if (same && match !== null && found === null) found = caller;
  }
  return found;
}
