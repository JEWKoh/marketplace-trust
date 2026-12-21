import type { ErrorCode } from "../domain/errors.js";
import { errorBody } from "../domain/schemas.js";

export const defaultTimeoutMs = 2000;
export const identityTimeoutMs = 1000;

/** Any object with a zod-style safeParse. */
export type ResponseSchema<T> = { safeParse(data: unknown): { success: true; data: T } | { success: false } };

export interface CallOptions<T> {
  baseUrl: string;
  token: string;
  /** A fixed path chosen by the calling module. Never taken from a request (NF-SEC-13). */
  path: string;
  schema: ResponseSchema<T>;
  method?: "GET" | "POST" | "PATCH";
  body?: unknown;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export type CallResult<T> = { kind: "ok"; data: T } | { kind: "error"; code: ErrorCode } | { kind: "unavailable" };

function parseJson(text: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}

/**
 * Calls one service with its link token. The answer is validated with a schema (NF-ZT-05). A failure of any kind
 * (network error, timeout, bad body) is "unavailable". A refusal with a known error code passes on the code only,
 * never the raw body. There is no retry inside a request (SPEC.md section 4).
 */
export async function callService<T>(options: CallOptions<T>): Promise<CallResult<T>> {
  let url: URL;
  try {
    url = new URL(options.path, options.baseUrl);
  } catch {
    return { kind: "unavailable" };
  }
  const headers = new Headers({ Accept: "application/json", Authorization: `Bearer ${options.token}` });
  if (options.body !== undefined) headers.set("Content-Type", "application/json");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? defaultTimeoutMs);
  try {
    const response = await (options.fetchImpl ?? fetch)(url, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
      redirect: "error",
      cache: "no-store",
    });
    const parsed = parseJson(await response.text());
    if (!parsed.ok) return { kind: "unavailable" };
    if (response.ok) {
      const checked = options.schema.safeParse(parsed.value);
      return checked.success ? { kind: "ok", data: checked.data } : { kind: "unavailable" };
    }
    const refusal = errorBody.safeParse(parsed.value);
    return refusal.success ? { kind: "error", code: refusal.data.error.code } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  } finally {
    clearTimeout(timer);
  }
}
