import { describe, expect, it } from "vitest";
import { createIdentityClient } from "./identity-client";

const token = "i".repeat(40);
const env = { IDENTITY_URL: "http://identity.invalid:1", TOKEN_WEB_TO_IDENTITY: token, WEB_ORIGIN: "http://127.0.0.1:3000" };
const requestId = "6f1c6d62-9d56-4d4b-8d3e-1f2f6e2a9b11";
const user = { user: { id: "u1", displayName: "Ada Buyer", role: "buyer" } };
const me = { userId: "u1", role: "seller", displayName: "Ada Buyer", createdAt: "2026-01-01T00:00:00.000Z" };

type Seen = { url: string; method: string | undefined; headers: Headers; body: string | undefined };

function recorder(answer: () => Response): { fetchImpl: typeof fetch; seen: Seen[] } {
  const seen: Seen[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    seen.push({ url: String(input), method: init?.method, headers: new Headers(init?.headers), body: init?.body === undefined ? undefined : String(init.body) });
    return answer();
  }) as typeof fetch;
  return { fetchImpl, seen };
}

const withCookies = (body: unknown, status: number, cookies: string[]): Response => {
  const headers = new Headers();
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return Response.json(body, { status, headers });
};

describe("identity client (F-WEB-02, SPEC.md section 6.4)", () => {
  it("F-WEB-02 sign-up posts the three fields with the web token and the web origin, and returns every Set-Cookie", async () => {
    const cookies = ["__Secure-better-auth.session_token=abc; Path=/; HttpOnly; Secure; SameSite=Lax", "__Secure-better-auth.other=1; Path=/"];
    const { fetchImpl, seen } = recorder(() => withCookies(user, 201, cookies));
    const outcome = await createIdentityClient({ fetchImpl, env }).signUp({ name: "Ada Buyer", email: "ada@example.com", password: "a long enough password" }, { clientIp: "203.0.113.9" });
    expect(outcome.result).toEqual({ kind: "ok", data: user });
    expect(outcome.setCookies).toEqual(cookies);
    expect(seen[0]?.url).toBe("http://identity.invalid:1/v1/sign-up");
    expect(seen[0]?.method).toBe("POST");
    expect(seen[0]?.headers.get("authorization")).toBe(`Bearer ${token}`);
    expect(seen[0]?.headers.get("origin")).toBe("http://127.0.0.1:3000");
    expect(seen[0]?.headers.get("x-client-ip")).toBe("203.0.113.9");
    expect(JSON.parse(seen[0]?.body ?? "")).toEqual({ name: "Ada Buyer", email: "ada@example.com", password: "a long enough password" });
  });

  it("T-WEB-006 a wrong password gives the safe error and no cookie", async () => {
    const { fetchImpl } = recorder(() => Response.json({ error: { code: "E_UNAUTHENTICATED", message: "Email or password is not correct.", requestId } }, { status: 401 }));
    const outcome = await createIdentityClient({ fetchImpl, env }).signIn({ email: "ada@example.com", password: "wrong password here" }, {});
    expect(outcome).toEqual({ result: { kind: "error", error: { code: "E_UNAUTHENTICATED", message: "Email or password is not correct." } }, setCookies: [] });
  });

  it("F-WEB-02 sign-in answers ok with the user and relays the cookie", async () => {
    const { fetchImpl, seen } = recorder(() => withCookies(user, 200, ["s=1; HttpOnly"]));
    const outcome = await createIdentityClient({ fetchImpl, env }).signIn({ email: "ada@example.com", password: "correct horse battery" }, {});
    expect(outcome.result).toEqual({ kind: "ok", data: user });
    expect(outcome.setCookies).toEqual(["s=1; HttpOnly"]);
    expect(seen[0]?.url).toBe("http://identity.invalid:1/v1/sign-in");
    expect(seen[0]?.headers.has("x-client-ip")).toBe(false);
  });

  it("F-WEB-02 sign-out and become-seller send the session cookie in X-User-Cookie and no body", async () => {
    const out = recorder(() => withCookies({}, 200, ["s=; Max-Age=0"]));
    const signedOut = await createIdentityClient({ fetchImpl: out.fetchImpl, env }).signOut("s=abc", {});
    expect(signedOut.result).toEqual({ kind: "ok", data: {} });
    expect(signedOut.setCookies).toEqual(["s=; Max-Age=0"]);
    expect(out.seen[0]?.url).toBe("http://identity.invalid:1/v1/sign-out");
    expect(out.seen[0]?.headers.get("x-user-cookie")).toBe("s=abc");
    expect(out.seen[0]?.headers.get("origin")).toBe("http://127.0.0.1:3000");
    expect(out.seen[0]?.body).toBeUndefined();
    const seller = recorder(() => Response.json(me));
    expect(await createIdentityClient({ fetchImpl: seller.fetchImpl, env }).becomeSeller("s=abc", {})).toEqual({ kind: "ok", data: me });
    expect(seller.seen[0]?.url).toBe("http://identity.invalid:1/v1/me/seller");
    expect(seller.seen[0]?.headers.get("x-user-cookie")).toBe("s=abc");
  });

  it("F-WEB-02 resolve posts the cookie in the body, as the contract says, and sends no Origin", async () => {
    const { fetchImpl, seen } = recorder(() => Response.json(me));
    expect(await createIdentityClient({ fetchImpl, env }).resolveSession("s=abc")).toEqual({ kind: "ok", data: me });
    expect(seen[0]?.url).toBe("http://identity.invalid:1/internal/v1/session/resolve");
    expect(JSON.parse(seen[0]?.body ?? "")).toEqual({ cookie: "s=abc" });
    expect(seen[0]?.headers.has("x-user-cookie")).toBe(false);
  });

  it("F-WEB-02 an answer that fails its schema is unavailable and no cookie is returned", async () => {
    const { fetchImpl } = recorder(() => withCookies({ user: { id: "u1", displayName: "Ada", role: "admin" } }, 200, ["s=1"]));
    const outcome = await createIdentityClient({ fetchImpl, env }).signIn({ email: "ada@example.com", password: "correct horse battery" }, {});
    expect(outcome).toEqual({ result: { kind: "unavailable" }, setCookies: [] });
  });

  it("F-WEB-02 identity down is unavailable and no cookie is returned", async () => {
    const fetchImpl = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    const outcome = await createIdentityClient({ fetchImpl, env }).signUp({ name: "Ada", email: "ada@example.com", password: "a long enough password" }, {});
    expect(outcome).toEqual({ result: { kind: "unavailable" }, setCookies: [] });
  });
});
