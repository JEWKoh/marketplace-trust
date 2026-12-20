import { isIP } from "node:net";
import type { Caller } from "../config/env.js";

/** The client address for rate limits. X-Client-Ip counts only from web and only when it is an address (SPEC.md 5.2). */
export function clientIpOf(caller: Caller, header: string | undefined, remoteAddress: string | undefined): string {
  if (caller === "web" && header !== undefined && isIP(header) !== 0) return header;
  return remoteAddress ?? "unknown";
}
