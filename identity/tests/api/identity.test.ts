import { describe, expect, it } from "vitest";
import * as signUpContract from "../../../contracts/identity/sign-up.schema.js";
import * as signInContract from "../../../contracts/identity/sign-in.schema.js";
import * as signOutContract from "../../../contracts/identity/sign-out.schema.js";
import * as meSellerContract from "../../../contracts/identity/me-seller.schema.js";
import * as resolveContract from "../../../contracts/identity/session-resolve.schema.js";
import * as userContract from "../../../contracts/identity/user-by-id.schema.js";
import * as lookupContract from "../../../contracts/identity/user-lookup.schema.js";
import { errorBodySchema } from "../../../contracts/errors.js";
import { buildTestApp, call, goodPassword, signUp, uniqueEmail } from "../helpers/test-app.js";

const resolve = (t: ReturnType<typeof buildTestApp>, cookie: string, caller: "catalog" | "web" = "catalog") =>
  call(t, "post", "/internal/v1/session/resolve", { caller, body: { cookie } });

describe("sign up (F-IDN-01)", () => {
  it("T-IDN-001: [identity] sign up creates a buyer", async () => {
    const t = buildTestApp();
    const res = await call(t, "post", "/v1/sign-up", { body: { name: "Ada Buyer", email: "ada@example.test", password: goodPassword } });
    expect(res.status).toBe(201);
    expect(signUpContract.responseSchema.parse(res.body).user.role).toBe("buyer");
    expect(res.body.user.displayName).toBe("Ada Buyer");
    expect(res.headers["set-cookie"]?.length).toBeGreaterThan(0);
    expect(res.headers["set-cookie"]?.[0]).toContain("better-auth.session_token=");
  });

  it("T-IDN-002: [identity] a duplicate email is refused with the generic message", async () => {
    const t = buildTestApp();
    const first = await signUp(t);
    const again = await call(t, "post", "/v1/sign-up", { body: { name: "Other", email: first.email, password: goodPassword }, ip: "10.0.0.2" });
    expect(again.status).toBe(409);
    const body = errorBodySchema.parse(again.body);
    expect(body.error.code).toBe("E_CONFLICT");
    expect(body.error.message).toBe("The account could not be created.");
    expect(JSON.stringify(again.body)).not.toContain(first.email);
    expect(t.db.user).toHaveLength(1);
  });

  it("T-IDN-003: [identity] an 11 character password is refused and nothing is written", async () => {
    const t = buildTestApp();
    const res = await call(t, "post", "/v1/sign-up", { body: { name: "Ada", email: uniqueEmail(), password: "a".repeat(11) } });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("E_VALIDATION");
    expect(t.db.user).toHaveLength(0);
    expect(t.db.account).toHaveLength(0);
    expect(t.db.session).toHaveLength(0);
  });
});

describe("sign in and sign out (F-IDN-02)", () => {
  it("T-IDN-004: [identity] sign in starts a session", async () => {
    const t = buildTestApp();
    const account = await signUp(t);
    const res = await call(t, "post", "/v1/sign-in", { body: { email: account.email, password: goodPassword }, ip: "10.0.0.9" });
    expect(res.status).toBe(200);
    expect(signInContract.responseSchema.parse(res.body).user.id).toBe(account.userId);
    expect(res.headers["set-cookie"]?.[0]).toContain("better-auth.session_token=");
  });

  it("T-IDN-005: [identity] a wrong password and an unknown email look the same", async () => {
    const t = buildTestApp();
    const account = await signUp(t);
    const wrong = await call(t, "post", "/v1/sign-in", { body: { email: account.email, password: "not the password" }, ip: "10.0.0.3" });
    const unknown = await call(t, "post", "/v1/sign-in", { body: { email: "nobody@example.test", password: "not the password" }, ip: "10.0.0.4" });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.error.code).toBe("E_UNAUTHENTICATED");
    const strip = (body: { error: Record<string, string> }) => ({ ...body.error, requestId: "x" });
    expect(strip(wrong.body)).toEqual(strip(unknown.body));
    expect(wrong.headers["set-cookie"]).toBeUndefined();
  });

  it("T-IDN-006: [identity] sign out ends the session", async () => {
    const t = buildTestApp();
    const account = await signUp(t);
    expect((await resolve(t, account.cookie)).status).toBe(200);
    const out = await call(t, "post", "/v1/sign-out", { cookie: account.cookie });
    expect(out.status).toBe(200);
    expect(signOutContract.responseSchema.parse(out.body)).toEqual({});
    const after = await resolve(t, account.cookie);
    expect(after.status).toBe(401);
    expect(after.body.error.code).toBe("E_UNAUTHENTICATED");
  });
});

describe("resolve a session (F-IDN-03)", () => {
  it("T-IDN-007: [identity] a valid cookie resolves to the user and the role from the database", async () => {
    const t = buildTestApp();
    const seller = await signUp(t, "seller");
    const res = await resolve(t, seller.cookie);
    expect(res.status).toBe(200);
    const body = resolveContract.responseSchema.parse(res.body);
    expect(body).toMatchObject({ userId: seller.userId, role: "seller", displayName: "Test User" });
    expect(Number.isNaN(Date.parse(body.createdAt))).toBe(false);
  });

  it("T-IDN-008: [identity] an expired session is refused", async () => {
    const t = buildTestApp();
    const account = await signUp(t);
    for (const row of t.db.session) row["expiresAt"] = new Date(Date.now() - 1000);
    const res = await resolve(t, account.cookie);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("E_UNAUTHENTICATED");
  });

  it("T-IDN-009: [identity] resolve needs a service token", async () => {
    const t = buildTestApp();
    const account = await signUp(t);
    const res = await call(t, "post", "/internal/v1/session/resolve", { caller: null, body: { cookie: account.cookie } });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("E_SERVICE_AUTH");
  });

  it("T-IDN-009: [identity] a missing or unknown cookie is E_UNAUTHENTICATED", async () => {
    const t = buildTestApp();
    for (const cookie of ["", "__Secure-better-auth.session_token=nope.nope"]) {
      const res = await resolve(t, cookie);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("E_UNAUTHENTICATED");
    }
  });
});

describe("become a seller (F-IDN-04)", () => {
  it("T-IDN-010: [identity] a buyer becomes a seller and a seller stays one", async () => {
    const t = buildTestApp();
    const buyer = await signUp(t);
    const res = await call(t, "post", "/v1/me/seller", { cookie: buyer.cookie });
    expect(res.status).toBe(200);
    expect(meSellerContract.responseSchema.parse(res.body).role).toBe("seller");
    expect((await resolve(t, buyer.cookie)).body.role).toBe("seller");
    const again = await call(t, "post", "/v1/me/seller", { cookie: buyer.cookie });
    expect(again.status).toBe(200);
    expect(again.body.role).toBe("seller");
  });

  it("T-IDN-010: [identity] without a session the answer is E_UNAUTHENTICATED", async () => {
    const t = buildTestApp();
    const res = await call(t, "post", "/v1/me/seller", {});
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("E_UNAUTHENTICATED");
  });

  it("T-IDN-011: [identity] a moderator cannot change role", async () => {
    const t = buildTestApp();
    const moderator = await signUp(t, "moderator");
    const res = await call(t, "post", "/v1/me/seller", { cookie: moderator.cookie });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("E_FORBIDDEN");
    expect((await resolve(t, moderator.cookie)).body.role).toBe("moderator");
  });

  it("T-IDN-012: [identity] no endpoint creates a moderator", async () => {
    const t = buildTestApp();
    const signUpRes = await call(t, "post", "/v1/sign-up", { body: { name: "Eve", email: uniqueEmail(), password: goodPassword, role: "moderator" } });
    expect(signUpRes.status).toBe(400);
    expect(signUpRes.body.error.code).toBe("E_VALIDATION");
    expect(t.db.user).toHaveLength(0);
    const buyer = await signUp(t);
    const profile = await call(t, "post", "/v1/me/seller", { cookie: buyer.cookie, body: { role: "moderator" } });
    expect(profile.status).toBe(400);
    expect(profile.body.error.code).toBe("E_VALIDATION");
    expect((await resolve(t, buyer.cookie)).body.role).toBe("buyer");
  });
});

describe("user lookup (F-IDN-05)", () => {
  it("T-IDN-013: [identity] only public fields are returned", async () => {
    const t = buildTestApp();
    const seller = await signUp(t, "seller");
    const res = await call(t, "get", `/internal/v1/users/${seller.userId}`, { caller: "catalog" });
    expect(res.status).toBe(200);
    expect(userContract.responseSchema.parse(res.body)).toEqual({ id: seller.userId, displayName: "Test User", role: "seller" });
    expect(JSON.stringify(res.body)).not.toContain("@");
  });

  it("T-IDN-014: [identity] an unknown id is E_NOT_FOUND", async () => {
    const t = buildTestApp();
    const res = await call(t, "get", "/internal/v1/users/doesNotExist123", { caller: "community" });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("E_NOT_FOUND");
  });

  it("T-IDN-015: [identity] lookup by email is limited to catalog, community and orders", async () => {
    const t = buildTestApp();
    const seller = await signUp(t, "seller");
    for (const caller of ["moderation", "web"] as const) {
      const res = await call(t, "get", `/internal/v1/users/lookup?email=${encodeURIComponent(seller.email)}`, { caller });
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("E_FORBIDDEN");
    }
    const ok = await call(t, "get", `/internal/v1/users/lookup?email=${encodeURIComponent(seller.email)}`, { caller: "orders" });
    expect(ok.status).toBe(200);
    expect(lookupContract.responseSchema.parse(ok.body)).toEqual({ id: seller.userId });
    const unknown = await call(t, "get", "/internal/v1/users/lookup?email=nobody%40example.test", { caller: "orders" });
    expect(unknown.status).toBe(404);
    const foreign = await call(t, "get", "/internal/v1/users/lookup?email=someone%40example.com", { caller: "orders" });
    expect(foreign.status).toBe(404);
    const extra = await call(t, "get", `/internal/v1/users/lookup?email=${encodeURIComponent(seller.email)}&role=seller`, { caller: "orders" });
    expect(extra.status).toBe(400);
  });
});

describe("rate limits (F-IDN-06)", () => {
  it("T-IDN-016: [identity] the sixth sign-in from one IP in a minute is refused", async () => {
    const t = buildTestApp();
    const statuses: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      statuses.push((await call(t, "post", "/v1/sign-in", { body: { email: `n${i}@example.test`, password: "wrong password" }, ip: "10.1.1.1" })).status);
    }
    expect(statuses).toEqual([401, 401, 401, 401, 401]);
    const sixth = await call(t, "post", "/v1/sign-in", { body: { email: "n6@example.test", password: "wrong password" }, ip: "10.1.1.1" });
    expect(sixth.status).toBe(429);
    expect(sixth.body.error.code).toBe("E_RATE_LIMIT");
    expect(Number(sixth.headers["retry-after"])).toBeGreaterThan(0);
    const other = await call(t, "post", "/v1/sign-in", { body: { email: "n7@example.test", password: "wrong password" }, ip: "10.1.1.2" });
    expect(other.status).toBe(401);
    t.clock.now += 60_000;
    const later = await call(t, "post", "/v1/sign-in", { body: { email: "n8@example.test", password: "wrong password" }, ip: "10.1.1.1" });
    expect(later.status).toBe(401);
  });

  it("T-IDN-016: [identity] the sixth sign-up from one IP in a minute is refused", async () => {
    const t = buildTestApp();
    for (let i = 0; i < 5; i += 1) {
      const res = await call(t, "post", "/v1/sign-up", { body: { name: "N", email: uniqueEmail(), password: goodPassword }, ip: "10.2.2.2" });
      expect(res.status).toBe(201);
    }
    const sixth = await call(t, "post", "/v1/sign-up", { body: { name: "N", email: uniqueEmail(), password: goodPassword }, ip: "10.2.2.2" });
    expect(sixth.status).toBe(429);
    expect(sixth.body.error.code).toBe("E_RATE_LIMIT");
  });

  it("T-IDN-017: [identity] ten failed sign-ins for one email from different IPs block the eleventh", async () => {
    const t = buildTestApp();
    const account = await signUp(t);
    for (let i = 0; i < 10; i += 1) {
      const res = await call(t, "post", "/v1/sign-in", { body: { email: account.email, password: "wrong password" }, ip: `10.3.0.${i + 1}` });
      expect(res.status).toBe(401);
    }
    const eleventh = await call(t, "post", "/v1/sign-in", { body: { email: account.email, password: goodPassword }, ip: "10.3.0.200" });
    expect(eleventh.status).toBe(429);
    expect(eleventh.body.error.code).toBe("E_RATE_LIMIT");
    expect(Number(eleventh.headers["retry-after"])).toBeGreaterThan(0);
    t.clock.now += 900_000;
    const later = await call(t, "post", "/v1/sign-in", { body: { email: account.email, password: goodPassword }, ip: "10.3.0.201" });
    expect(later.status).toBe(200);
  });
});

describe("session cookie (NF-SEC-07)", () => {
  it("T-SEC-013: [identity] the cookie is HttpOnly, Secure, SameSite=Lax and lasts 7 days", async () => {
    const t = buildTestApp();
    const res = await call(t, "post", "/v1/sign-up", { body: { name: "Ada", email: uniqueEmail(), password: goodPassword } });
    const cookie = (res.headers["set-cookie"] as unknown as string[])[0] ?? "";
    expect(cookie).toMatch(/^__Secure-better-auth\.session_token=/);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain(`Max-Age=${7 * 24 * 3600}`);
  });
});
