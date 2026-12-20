import { errorBodySchema } from "../../../../contracts/errors";
import type { ClientResult, ServiceName } from "../../shared/lib/marketplace-client";
import { minTokenLength, services } from "../config/services";
import type { Env } from "../config/web";

/** Any object with a zod-style safeParse. Keeps web and contracts/ free of a shared zod type. */
export type ResponseSchema<T> = { safeParse(data: unknown): { success: true; data: T } | { success: false } };

export type CallOptions<T> = {
  service: ServiceName;
  /** A fixed path chosen by the calling module. Never taken from a request (NF-SEC-13). */
  path: string;
  schema: ResponseSchema<T>;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  /** The session cookie of the user, forwarded as X-User-Cookie. */
  cookie?: string;
  /** The client IP, forwarded as X-Client-Ip. */
  clientIp?: string;
  /** False for GET /health, which needs no token. */
  withToken?: boolean;
  fetchImpl?: typeof fetch;
  env?: Env;
  timeoutMs?: number;
};

function parseJson(text: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}

/**
 * Calls one service from server code. The answer is validated with the contract schema (NF-ZT-08). A failure
 * of any kind (missing token, network error, timeout, bad body) is "unavailable". A refusal with a known
 * error code passes on the code and the safe message only, never the raw body (F-WEB-20).
 */
export async function callService<T>(options: CallOptions<T>): Promise<ClientResult<T>> {
  const config = services[options.service];
  const env = options.env ?? process.env;
  const withToken = options.withToken ?? true;
  const token = env[config.tokenVariable];
  if (withToken && (token === undefined || token.length < minTokenLength)) return { kind: "unavailable" };

  let url: URL;
  try {
    url = new URL(options.path, env[config.urlVariable] ?? config.defaultUrl);
  } catch {
    return { kind: "unavailable" };
  }

  const headers = new Headers({ Accept: "application/json" });
  if (withToken && token !== undefined) headers.set("Authorization", `Bearer ${token}`);
  if (options.cookie !== undefined) headers.set("X-User-Cookie", options.cookie);
  if (options.clientIp !== undefined) headers.set("X-Client-Ip", options.clientIp);
  if (options.body !== undefined) headers.set("Content-Type", "application/json");

  try {
    const response = await (options.fetchImpl ?? fetch)(url, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(options.timeoutMs ?? config.timeoutMs),
      redirect: "error",
      cache: "no-store",
    });
    const parsed = parseJson(await response.text());
    if (!parsed.ok) return { kind: "unavailable" };
    if (response.ok) {
      const checked = options.schema.safeParse(parsed.value);
      return checked.success ? { kind: "ok", data: checked.data } : { kind: "unavailable" };
    }
    const refusal = errorBodySchema.safeParse(parsed.value);
    return refusal.success ? { kind: "error", error: { code: refusal.data.error.code, message: refusal.data.error.message } } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}
