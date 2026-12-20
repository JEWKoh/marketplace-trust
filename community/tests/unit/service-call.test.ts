import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AppError } from "../../src/domain/errors.js";
import { HttpCatalogClient } from "../../src/repositories/http-catalog-client.js";
import { HttpIdentityClient } from "../../src/repositories/http-identity-client.js";
import { callService, defaultTimeoutMs, identityTimeoutMs } from "../../src/repositories/service-call.js";
import { repoRoot } from "../../../tests/helpers/repo-root.js";

const schema = z.strictObject({ ok: z.literal(true) });
const token = "t".repeat(40);
const baseUrl = "http://peer.test";

function answer(status: number, body: unknown): typeof fetch {
  return async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

/** A call that never answers and only ends when it is aborted. */
const hanging: typeof fetch = (_input, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
  });

const listingExample = (JSON.parse(readFileSync(`${repoRoot}/contracts/catalog/examples/internal-listing.valid.json`, "utf8")) as { response: unknown[] }).response[0] as { id: string };
const sessionExample = (JSON.parse(readFileSync(`${repoRoot}/contracts/identity/examples/session-resolve.valid.json`, "utf8")) as { response: unknown[] }).response[0];

afterEach(() => {
  vi.useRealTimers();
});

describe("calls to other services (NF-ZT-05, NF-FS-02, NF-SEC-01)", () => {
  it("T-ZT-009: [community] a body that fails its schema is reported as unavailable", async () => {
    const bad: unknown[] = ["<html>oops</html>", "not json", { ok: false }, { ok: true, extra: 1 }, [], null, ""];
    for (const body of bad) {
      expect(await callService({ baseUrl, token, path: "/x", schema, fetchImpl: answer(200, body) }), JSON.stringify(body)).toEqual({ kind: "unavailable" });
    }
    expect(await callService({ baseUrl, token, path: "/x", schema, fetchImpl: answer(200, { ok: true }) })).toEqual({ kind: "ok", data: { ok: true } });
  });

  it("T-ZT-009: [community] an error answer without a valid error body, a network failure and a redirect are unavailable", async () => {
    expect(await callService({ baseUrl, token, path: "/x", schema, fetchImpl: answer(500, "<html>boom</html>") })).toEqual({ kind: "unavailable" });
    expect(await callService({ baseUrl, token, path: "/x", schema, fetchImpl: answer(401, { error: { code: "E_NOPE" } }) })).toEqual({ kind: "unavailable" });
    const failing: typeof fetch = async () => {
      throw new Error("connect ECONNREFUSED 127.0.0.1:4001");
    };
    expect(await callService({ baseUrl, token, path: "/x", schema, fetchImpl: failing })).toEqual({ kind: "unavailable" });
    let redirect: RequestRedirect | undefined;
    const spy: typeof fetch = async (_input, init) => {
      redirect = init?.redirect;
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };
    await callService({ baseUrl, token, path: "/x", schema, fetchImpl: spy });
    expect(redirect).toBe("error");
  });

  it("T-ZT-009: [community] a known error answer passes on only its code", async () => {
    const body = { error: { code: "E_UNAUTHENTICATED", message: "Please sign in.", requestId: "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e" } };
    expect(await callService({ baseUrl, token, path: "/x", schema, fetchImpl: answer(401, body) })).toEqual({ kind: "error", code: "E_UNAUTHENTICATED" });
  });

  it("T-FS-003: [community] a call that does not answer fails after 2000 ms", async () => {
    vi.useFakeTimers();
    expect(defaultTimeoutMs).toBe(2000);
    let settled: unknown;
    const pending = callService({ baseUrl, token, path: "/x", schema, fetchImpl: hanging }).then((result) => {
      settled = result;
    });
    await vi.advanceTimersByTimeAsync(1999);
    expect(settled).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    await pending;
    expect(settled).toEqual({ kind: "unavailable" });
  });

  it("T-FS-004: [community] a call to identity fails after 1000 ms", async () => {
    vi.useFakeTimers();
    expect(identityTimeoutMs).toBe(1000);
    const client = new HttpIdentityClient({ baseUrl, token, fetchImpl: hanging });
    let settled: unknown;
    const pending = client.resolveSession("session=abc").catch((error: unknown) => {
      settled = error;
    });
    await vi.advanceTimersByTimeAsync(999);
    expect(settled).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    await pending;
    expect(settled).toBeInstanceOf(AppError);
    expect((settled as AppError).code).toBe("E_UPSTREAM");
  });
});

describe("the identity client (NF-ZT-05)", () => {
  it("T-SEC-002: [community] a malformed answer from identity is reported as unavailable", async () => {
    const bad: unknown[] = [{ userId: 42 }, { userId: "u1", role: "admin", displayName: "A", createdAt: "2026-12-20T18:28:20.833Z" }, { ...(sessionExample as object), email: "a@example.test" }, "nope"];
    for (const body of bad) {
      const client = new HttpIdentityClient({ baseUrl, token, fetchImpl: answer(200, body) });
      await expect(client.resolveSession("session=abc")).rejects.toMatchObject({ code: "E_UPSTREAM" });
    }
    const lookup = new HttpIdentityClient({ baseUrl, token, fetchImpl: answer(200, { id: 7 }) });
    await expect(lookup.lookupSeedUser("seller1@example.test")).rejects.toMatchObject({ code: "E_UPSTREAM" });
    const user = new HttpIdentityClient({ baseUrl, token, fetchImpl: answer(200, { id: "u1", displayName: "A", role: "buyer", email: "x" }) });
    await expect(user.publicUser("u1")).rejects.toMatchObject({ code: "E_UPSTREAM" });
  });

  it("T-ZT-009: [community] a valid session answer from the contract example is accepted", async () => {
    const client = new HttpIdentityClient({ baseUrl, token, fetchImpl: answer(200, sessionExample) });
    await expect(client.resolveSession("session=abc")).resolves.toMatchObject({ role: "moderator", displayName: "Mo Derator" });
  });

  it("T-ZT-009: [community] identity says no session, or refuses the token, or is broken", async () => {
    const unauthenticated = { error: { code: "E_UNAUTHENTICATED", message: "Email or password is not correct.", requestId: "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e" } };
    const serviceAuth = { error: { code: "E_SERVICE_AUTH", message: "Service authentication failed.", requestId: "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e" } };
    await expect(new HttpIdentityClient({ baseUrl, token, fetchImpl: answer(401, unauthenticated) }).resolveSession("a=b")).rejects.toMatchObject({ code: "E_UNAUTHENTICATED" });
    await expect(new HttpIdentityClient({ baseUrl, token, fetchImpl: answer(401, serviceAuth) }).resolveSession("a=b")).rejects.toMatchObject({ code: "E_UPSTREAM" });
    await expect(new HttpIdentityClient({ baseUrl, token, fetchImpl: answer(500, "<html>") }).resolveSession("a=b")).rejects.toMatchObject({ code: "E_UPSTREAM" });
    await expect(new HttpIdentityClient({ baseUrl, token, fetchImpl: answer(404, { error: { code: "E_NOT_FOUND", message: "Not found.", requestId: "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e" } }) }).publicUser("u1")).rejects.toMatchObject({ code: "E_NOT_FOUND" });
  });

  it("T-ZT-001: [community] the client sends the link token, the cookie and a fixed path, and never puts the cookie in the URL", async () => {
    const seen: { url: string; method: string; headers: Headers; body: unknown }[] = [];
    const spy: typeof fetch = async (input, init) => {
      seen.push({ url: String(input), method: init?.method ?? "GET", headers: new Headers(init?.headers), body: init?.body });
      return new Response(JSON.stringify(sessionExample), { status: 200 });
    };
    const client = new HttpIdentityClient({ baseUrl, token, fetchImpl: spy });
    await client.resolveSession("session=abc");
    expect(seen[0]?.url).toBe("http://peer.test/internal/v1/session/resolve");
    expect(seen[0]?.method).toBe("POST");
    expect(seen[0]?.headers.get("authorization")).toBe(`Bearer ${token}`);
    expect(seen[0]?.body).toBe(JSON.stringify({ cookie: "session=abc" }));
    const lookup: typeof fetch = async (input, init) => {
      seen.push({ url: String(input), method: init?.method ?? "GET", headers: new Headers(init?.headers), body: undefined });
      return new Response(JSON.stringify({ id: "u1Qk3" }), { status: 200 });
    };
    await new HttpIdentityClient({ baseUrl, token, fetchImpl: lookup }).lookupSeedUser("seller1+x@example.test");
    expect(seen[1]?.url).toBe("http://peer.test/internal/v1/users/lookup?email=seller1%2Bx%40example.test");
  });
});

describe("the catalog client (NF-ZT-05, NF-FS-02)", () => {
  const unknown = { error: { code: "E_NOT_FOUND", message: "Not found.", requestId: "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e" } };

  it("T-ZT-009: [community] a valid listing from the contract example is accepted and an unknown listing is null", async () => {
    await expect(new HttpCatalogClient({ baseUrl, token, fetchImpl: answer(200, listingExample) }).listing(listingExample.id)).resolves.toEqual(listingExample);
    await expect(new HttpCatalogClient({ baseUrl, token, fetchImpl: answer(404, unknown) }).listing(listingExample.id)).resolves.toBeNull();
  });

  it("T-SEC-002: [community] a malformed answer from catalog is reported as unavailable", async () => {
    const bad: unknown[] = [{ ...listingExample, description: "no" }, { ...listingExample, priceCents: "1800" }, { ...listingExample, status: "scored" }, { ...listingExample, priceCents: 5 }, "nope", []];
    for (const body of bad) {
      await expect(new HttpCatalogClient({ baseUrl, token, fetchImpl: answer(200, body) }).listing(listingExample.id), JSON.stringify(body)).rejects.toMatchObject({ code: "E_UPSTREAM" });
    }
    const refused = { error: { code: "E_SERVICE_AUTH", message: "Service authentication failed.", requestId: "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e" } };
    await expect(new HttpCatalogClient({ baseUrl, token, fetchImpl: answer(401, refused) }).listing(listingExample.id)).rejects.toMatchObject({ code: "E_UPSTREAM" });
    await expect(new HttpCatalogClient({ baseUrl, token, fetchImpl: answer(500, "<html>") }).listing(listingExample.id)).rejects.toMatchObject({ code: "E_UPSTREAM" });
  });

  it("T-ZT-001: [community] the client sends the link token and a fixed path with the id encoded", async () => {
    const seen: { url: string; method: string; headers: Headers }[] = [];
    const spy: typeof fetch = async (input, init) => {
      seen.push({ url: String(input), method: init?.method ?? "GET", headers: new Headers(init?.headers) });
      return new Response(JSON.stringify(listingExample), { status: 200 });
    };
    await new HttpCatalogClient({ baseUrl, token, fetchImpl: spy }).listing(listingExample.id);
    expect(seen[0]?.url).toBe(`http://peer.test/internal/v1/listings/${listingExample.id}`);
    expect(seen[0]?.method).toBe("GET");
    expect(seen[0]?.headers.get("authorization")).toBe(`Bearer ${token}`);
    await new HttpCatalogClient({ baseUrl, token, fetchImpl: spy }).listing("../../v1/orders?x=1");
    expect(seen[1]?.url).toBe("http://peer.test/internal/v1/listings/..%2F..%2Fv1%2Forders%3Fx%3D1");
  });

  it("T-FS-003: [community] a call to catalog that does not answer fails after 2000 ms", async () => {
    vi.useFakeTimers();
    let settled: unknown;
    const pending = new HttpCatalogClient({ baseUrl, token, fetchImpl: hanging })
      .listing(listingExample.id)
      .catch((error: unknown) => {
        settled = error;
      });
    await vi.advanceTimersByTimeAsync(1999);
    expect(settled).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    await pending;
    expect(settled).toBeInstanceOf(AppError);
    expect((settled as AppError).code).toBe("E_UPSTREAM");
  });
});
