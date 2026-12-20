import { describe, expect, it, vi } from "vitest";
import { errorBodySchema } from "../../../contracts/errors";
import { createAccountRoutes } from "../../src/server/account-routes";
import type { IdentityClient, SessionOutcome } from "../../src/server/clients/identity-client";
import type { ClientResult } from "../../src/shared/lib/marketplace-client";

const webOrigin = "http://web.invalid:3000";
const user = { user: { id: "u1", displayName: "Ada Buyer", role: "buyer" as const } };
const me = { userId: "u1", role: "seller" as const, displayName: "Ada Buyer", createdAt: "2026-01-01T00:00:00.000Z" };
const cookie = "__Secure-better-auth.session_token=abc; Path=/; HttpOnly; Secure; SameSite=Lax";

function fakeIdentity(overrides: Partial<IdentityClient> = {}): IdentityClient & { calls: unknown[][] } {
  const calls: unknown[][] = [];
  const ok = <T,>(data: T, setCookies: string[] = []): SessionOutcome<T> => ({ result: { kind: "ok", data }, setCookies });
  const client: IdentityClient = {
    signUp: async (...args) => (calls.push(["signUp", ...args]), ok(user, [cookie])),
    signIn: async (...args) => (calls.push(["signIn", ...args]), ok(user, [cookie])),
    signOut: async (...args) => (calls.push(["signOut", ...args]), ok({}, ["__Secure-better-auth.session_token=; Max-Age=0"])),
    becomeSeller: async (...args) => (calls.push(["becomeSeller", ...args]), { kind: "ok", data: me } as ClientResult<typeof me>),
    resolveSession: async () => ({ kind: "ok", data: me }),
    ...overrides,
  };
  return Object.assign(client, { calls });
}

function post(path: string, body: unknown, headers: Record<string, string> = {}, origin: string | null = webOrigin): Request {
  const all = new Headers({ "content-type": "application/json", ...headers });
  if (origin !== null) all.set("origin", origin);
  return new Request(`${webOrigin}${path}`, { method: "POST", headers: all, body: typeof body === "string" ? body : JSON.stringify(body) });
}

const signUpBody = { name: "Ada Buyer", email: "ada@example.com", password: "a long enough password" };

describe("account route handlers (F-WEB-02, NF-SEC-06)", () => {
  it("T-WEB-004 sign-up returns 201 with the user and relays the Set-Cookie of identity to the browser", async () => {
    const identity = fakeIdentity();
    const response = await createAccountRoutes({ identity, webOrigin }).signUp(post("/api/sign-up", signUpBody));
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual(user);
    expect(response.headers.getSetCookie()).toEqual([cookie]);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(identity.calls[0]).toEqual(["signUp", signUpBody, {}]);
  });

  it("F-WEB-02 sign-in returns 200 and relays the cookie, and forwards the last X-Forwarded-For address that is an IP", async () => {
    const identity = fakeIdentity();
    const body = { email: "ada@example.com", password: "correct horse battery" };
    const response = await createAccountRoutes({ identity, webOrigin }).signIn(post("/api/sign-in", body, { "x-forwarded-for": "198.51.100.1, 203.0.113.9" }));
    expect(response.status).toBe(200);
    expect(response.headers.getSetCookie()).toEqual([cookie]);
    expect(identity.calls[0]).toEqual(["signIn", body, { clientIp: "203.0.113.9" }]);
    await createAccountRoutes({ identity, webOrigin }).signIn(post("/api/sign-in", body, { "x-forwarded-for": "not an address" }));
    expect(identity.calls[1]).toEqual(["signIn", body, {}]);
  });

  it("T-WEB-006 a wrong password gives 401 with the generic message and sets no cookie", async () => {
    const identity = fakeIdentity({
      signIn: async () => ({ result: { kind: "error", error: { code: "E_UNAUTHENTICATED", message: "Email or password is not correct." } }, setCookies: [] }),
    });
    const response = await createAccountRoutes({ identity, webOrigin }).signIn(post("/api/sign-in", { email: "ada@example.com", password: "wrong password here" }));
    expect(response.status).toBe(401);
    const parsed = errorBodySchema.parse(await response.json());
    expect(parsed.error).toMatchObject({ code: "E_UNAUTHENTICATED", message: "Email or password is not correct." });
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it("F-WEB-02 identity down gives 503 E_UPSTREAM with a fixed message and sets no cookie", async () => {
    const identity = fakeIdentity({ signUp: async () => ({ result: { kind: "unavailable" }, setCookies: ["leak=1"] }) });
    const response = await createAccountRoutes({ identity, webOrigin }).signUp(post("/api/sign-up", signUpBody));
    expect(response.status).toBe(503);
    expect(errorBodySchema.parse(await response.json()).error.code).toBe("E_UPSTREAM");
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it("T-SEC-011 a foreign or missing Origin is refused with E_ORIGIN and identity is not called", async () => {
    const identity = fakeIdentity();
    const routes = createAccountRoutes({ identity, webOrigin });
    for (const handler of [routes.signUp, routes.signIn, routes.signOut, routes.becomeSeller]) {
      for (const origin of ["https://evil.example", null]) {
        const response = await handler(post("/api/x", signUpBody, { cookie: "s=abc" }, origin));
        expect(response.status).toBe(403);
        expect(errorBodySchema.parse(await response.json()).error.code).toBe("E_ORIGIN");
      }
    }
    expect(identity.calls).toEqual([]);
  });

  it("T-ZT-006 a body that fails the contract is refused with E_VALIDATION before identity is called", async () => {
    const identity = fakeIdentity();
    const routes = createAccountRoutes({ identity, webOrigin });
    const bad = [
      { ...signUpBody, role: "moderator" },
      { ...signUpBody, password: "short" },
      { ...signUpBody, password: "p".repeat(129) },
      { ...signUpBody, email: "nope" },
      "not json",
      "[]",
    ];
    for (const body of bad) {
      const response = await routes.signUp(post("/api/sign-up", body));
      expect(response.status, JSON.stringify(body)).toBe(400);
      expect(errorBodySchema.parse(await response.json()).error.code).toBe("E_VALIDATION");
    }
    expect((await routes.signIn(post("/api/sign-in", { email: "ada@example.com", password: "p".repeat(129) }))).status).toBe(400);
    expect(identity.calls).toEqual([]);
  });

  it("NF-ZT-04 a body over 16384 bytes is refused with E_TOO_LARGE before it is parsed", async () => {
    const identity = fakeIdentity();
    const routes = createAccountRoutes({ identity, webOrigin });
    const response = await routes.signIn(post("/api/sign-in", JSON.stringify({ email: "ada@example.com", password: "p", pad: "x".repeat(16385) })));
    expect(response.status).toBe(413);
    expect(errorBodySchema.parse(await response.json()).error.code).toBe("E_TOO_LARGE");
    expect(identity.calls).toEqual([]);
  });

  it("F-WEB-02 sign-out sends the cookie of the request to identity and relays the cleared cookie", async () => {
    const identity = fakeIdentity();
    const response = await createAccountRoutes({ identity, webOrigin }).signOut(post("/api/sign-out", "", { cookie: "s=abc" }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({});
    expect(response.headers.getSetCookie()).toEqual(["__Secure-better-auth.session_token=; Max-Age=0"]);
    expect(identity.calls[0]).toEqual(["signOut", "s=abc", {}]);
  });

  it("F-WEB-02 sign-out and become-seller without a cookie are refused with E_UNAUTHENTICATED and identity is not called", async () => {
    const identity = fakeIdentity();
    const routes = createAccountRoutes({ identity, webOrigin });
    for (const handler of [routes.signOut, routes.becomeSeller]) {
      const response = await handler(post("/api/x", ""));
      expect(response.status).toBe(401);
      expect(errorBodySchema.parse(await response.json()).error.code).toBe("E_UNAUTHENTICATED");
    }
    expect(identity.calls).toEqual([]);
  });

  it("F-IDN-04 become-seller sends the cookie and returns the account with its new role", async () => {
    const identity = fakeIdentity();
    const response = await createAccountRoutes({ identity, webOrigin }).becomeSeller(post("/api/become-seller", "", { cookie: "s=abc" }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(me);
    expect(identity.calls[0]).toEqual(["becomeSeller", "s=abc", {}]);
  });

  it("F-WEB-02 a refusal from identity for a moderator passes on the code and safe message only", async () => {
    const identity = fakeIdentity({ becomeSeller: async () => ({ kind: "error", error: { code: "E_FORBIDDEN", message: "You are not allowed to do this." } }) });
    const response = await createAccountRoutes({ identity, webOrigin }).becomeSeller(post("/api/become-seller", "", { cookie: "s=abc" }));
    expect(response.status).toBe(403);
    expect(errorBodySchema.parse(await response.json()).error).toMatchObject({ code: "E_FORBIDDEN", message: "You are not allowed to do this." });
  });

  it("T-ZT-006 an oversized cookie is not sent to identity", async () => {
    const identity = fakeIdentity();
    const spy = vi.spyOn(identity, "signOut");
    const response = await createAccountRoutes({ identity, webOrigin }).signOut(post("/api/sign-out", "", { cookie: `s=${"a".repeat(4100)}` }));
    expect(response.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });
});
