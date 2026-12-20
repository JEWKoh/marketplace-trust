import { describe, expect, it } from "vitest";
import { callService } from "./service-call";
import { healthSchema } from "./http-marketplace-client";

const TOKEN_CATALOG = "c".repeat(40);
const TOKEN_IDENTITY = "i".repeat(40);
const env = {
  CATALOG_URL: "http://catalog.invalid:1",
  IDENTITY_URL: "http://identity.invalid:2",
  TOKEN_WEB_TO_CATALOG: TOKEN_CATALOG,
  TOKEN_WEB_TO_IDENTITY: TOKEN_IDENTITY,
};

type Seen = { url: string; headers: Headers; signal: AbortSignal | undefined };

function recordingFetch(response: () => Response): { fetchImpl: typeof fetch; seen: Seen[] } {
  const seen: Seen[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    seen.push({ url: String(input), headers: new Headers(init?.headers), signal: init?.signal ?? undefined });
    return response();
  }) as typeof fetch;
  return { fetchImpl, seen };
}

describe("service calls from web (F-WEB-20)", () => {
  it("F-WEB-20 sends the token of the link, the cookie and the client IP, and no other token", async () => {
    const { fetchImpl, seen } = recordingFetch(() => Response.json({ status: "ok" }));
    await callService({ service: "catalog", path: "/v1/listings", schema: healthSchema, fetchImpl, env, cookie: "session=abc", clientIp: "203.0.113.9" });
    await callService({ service: "identity", path: "/v1/me", schema: healthSchema, fetchImpl, env });
    expect(seen[0]?.url).toBe("http://catalog.invalid:1/v1/listings");
    expect(seen[0]?.headers.get("authorization")).toBe(`Bearer ${TOKEN_CATALOG}`);
    expect(seen[0]?.headers.get("x-user-cookie")).toBe("session=abc");
    expect(seen[0]?.headers.get("x-client-ip")).toBe("203.0.113.9");
    expect(seen[1]?.headers.get("authorization")).toBe(`Bearer ${TOKEN_IDENTITY}`);
    expect(seen[1]?.headers.has("x-user-cookie")).toBe(false);
  });

  it("F-WEB-20 uses a 2000 ms timeout, and 1000 ms for identity", async () => {
    const { services } = await import("../config/services");
    expect(services.identity.timeoutMs).toBe(1000);
    for (const name of ["catalog", "community", "orders", "moderation"] as const) expect(services[name].timeoutMs).toBe(2000);
    const { fetchImpl, seen } = recordingFetch(() => Response.json({ status: "ok" }));
    await callService({ service: "catalog", path: "/x", schema: healthSchema, fetchImpl, env });
    expect(seen[0]?.signal).toBeInstanceOf(AbortSignal);
  });

  it("F-WEB-20 a missing or short token means no call and an unavailable result", async () => {
    const { fetchImpl, seen } = recordingFetch(() => Response.json({ status: "ok" }));
    const missing = await callService({ service: "orders", path: "/v1/orders", schema: healthSchema, fetchImpl, env });
    const short = await callService({ service: "catalog", path: "/v1/x", schema: healthSchema, fetchImpl, env: { ...env, TOKEN_WEB_TO_CATALOG: "short" } });
    expect(missing).toEqual({ kind: "unavailable" });
    expect(short).toEqual({ kind: "unavailable" });
    expect(seen).toEqual([]);
  });

  it("T-WEB-047 a body that fails its schema is unavailable", async () => {
    for (const body of [{ status: "ok", extra: 1 }, {}, { status: "down" }, "text", null]) {
      const { fetchImpl } = recordingFetch(() => new Response(JSON.stringify(body), { status: 200 }));
      expect(await callService({ service: "catalog", path: "/health", schema: healthSchema, fetchImpl, env, withToken: false }), JSON.stringify(body)).toEqual({ kind: "unavailable" });
    }
    const { fetchImpl } = recordingFetch(() => new Response("<html>not json</html>", { status: 200 }));
    expect(await callService({ service: "catalog", path: "/health", schema: healthSchema, fetchImpl, env, withToken: false })).toEqual({ kind: "unavailable" });
  });

  it("T-WEB-047 an error status passes on the service code and safe message, anything else is unavailable", async () => {
    const requestId = "6f1c6d62-9d56-4d4b-8d3e-1f2f6e2a9b11";
    const known = recordingFetch(() => Response.json({ error: { code: "E_FORBIDDEN", message: "You do not have access.", requestId } }, { status: 403 }));
    expect(await callService({ service: "catalog", path: "/v1/x", schema: healthSchema, fetchImpl: known.fetchImpl, env })).toEqual({
      kind: "error",
      error: { code: "E_FORBIDDEN", message: "You do not have access." },
    });
    const unknown = recordingFetch(() => new Response("Traceback (most recent call last)", { status: 500 }));
    expect(await callService({ service: "catalog", path: "/v1/x", schema: healthSchema, fetchImpl: unknown.fetchImpl, env })).toEqual({ kind: "unavailable" });
    const odd = recordingFetch(() => Response.json({ error: { code: "E_MADE_UP", message: "x", requestId } }, { status: 400 }));
    expect(await callService({ service: "catalog", path: "/v1/x", schema: healthSchema, fetchImpl: odd.fetchImpl, env })).toEqual({ kind: "unavailable" });
  });

  it("T-WEB-047 a network failure and a timeout are unavailable", async () => {
    const refused = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    expect(await callService({ service: "catalog", path: "/health", schema: healthSchema, fetchImpl: refused, env, withToken: false })).toEqual({ kind: "unavailable" });
    const hangs = ((_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      })) as typeof fetch;
    expect(await callService({ service: "catalog", path: "/health", schema: healthSchema, fetchImpl: hangs, env, withToken: false, timeoutMs: 5 })).toEqual({ kind: "unavailable" });
  });

  it("T-ZT-006 a cookie over 4096 characters is refused before any call, and one of 4096 is sent", async () => {
    const { fetchImpl, seen } = recordingFetch(() => Response.json({ status: "ok" }));
    const refused = await callService({ service: "identity", path: "/v1/me/seller", schema: healthSchema, fetchImpl, env, cookie: "c".repeat(4097) });
    expect(refused.kind).toBe("error");
    expect(refused.kind === "error" ? refused.error.code : "").toBe("E_VALIDATION");
    expect(seen).toHaveLength(0);
    await callService({ service: "identity", path: "/v1/me/seller", schema: healthSchema, fetchImpl, env, cookie: "c".repeat(4096) });
    expect(seen).toHaveLength(1);
  });

  it("F-WEB-02 the Origin header is sent when asked for, and the Set-Cookie headers of an ok answer can be read", async () => {
    const { fetchImpl, seen } = recordingFetch(() => new Response(JSON.stringify({ status: "ok" }), { headers: [["Set-Cookie", "a=1"], ["Set-Cookie", "b=2"]] }));
    const cookies: string[][] = [];
    await callService({ service: "identity", path: "/v1/sign-in", method: "POST", body: {}, schema: healthSchema, fetchImpl, env, origin: "http://127.0.0.1:3000", onHeaders: (headers) => cookies.push(headers.getSetCookie()) });
    expect(seen[0]?.headers.get("origin")).toBe("http://127.0.0.1:3000");
    expect(cookies).toEqual([["a=1", "b=2"]]);
  });
});
