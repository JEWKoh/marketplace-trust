import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AppError } from "../../src/domain/errors.js";
import { HttpIdentityClient } from "../../src/repositories/http-identity-client.js";
import { HttpOwnerClient } from "../../src/repositories/http-owner-client.js";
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

const statusExample = (JSON.parse(readFileSync(`${repoRoot}/contracts/catalog/examples/listing-status.valid.json`, "utf8")) as { response: { id: string; status: string; holdReason: string | null }[] }).response;
const sessionExample = (JSON.parse(readFileSync(`${repoRoot}/contracts/identity/examples/session-resolve.valid.json`, "utf8")) as { response: unknown[] }).response[0];

afterEach(() => {
  vi.useRealTimers();
});

describe("calls to other services (NF-ZT-05, NF-FS-02, NF-SEC-01)", () => {
  it("T-ZT-009: [moderation] a body that fails its schema is reported as unavailable", async () => {
    const bad: unknown[] = ["<html>oops</html>", "not json", { ok: false }, { ok: true, extra: 1 }, [], null, ""];
    for (const body of bad) {
      expect(await callService({ baseUrl, token, path: "/x", schema, fetchImpl: answer(200, body) }), JSON.stringify(body)).toEqual({ kind: "unavailable" });
    }
    expect(await callService({ baseUrl, token, path: "/x", schema, fetchImpl: answer(200, { ok: true }) })).toEqual({ kind: "ok", data: { ok: true } });
  });

  it("T-ZT-009: [moderation] an error answer without a valid error body, a network failure and a redirect are unavailable", async () => {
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

  it("T-ZT-009: [moderation] a known error answer passes on only its code", async () => {
    const body = { error: { code: "E_UNAUTHENTICATED", message: "Please sign in.", requestId: "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e" } };
    expect(await callService({ baseUrl, token, path: "/x", schema, fetchImpl: answer(401, body) })).toEqual({ kind: "error", code: "E_UNAUTHENTICATED" });
  });

  it("T-FS-003: [moderation] a call that does not answer fails after 2000 ms", async () => {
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

  it("T-FS-004: [moderation] a call to identity fails after 1000 ms", async () => {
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
  it("T-SEC-002: [moderation] a malformed answer from identity is reported as unavailable", async () => {
    const bad: unknown[] = [{ userId: 42 }, { userId: "u1", role: "admin", displayName: "A", createdAt: "2026-12-20T18:28:20.833Z" }, { ...(sessionExample as object), email: "a@example.test" }, "nope"];
    for (const body of bad) {
      const client = new HttpIdentityClient({ baseUrl, token, fetchImpl: answer(200, body) });
      await expect(client.resolveSession("session=abc")).rejects.toMatchObject({ code: "E_UPSTREAM" });
    }
  });

  it("T-ZT-009: [moderation] a valid session answer from the contract example is accepted", async () => {
    const client = new HttpIdentityClient({ baseUrl, token, fetchImpl: answer(200, sessionExample) });
    await expect(client.resolveSession("session=abc")).resolves.toMatchObject({ role: "moderator", displayName: "Mo Derator" });
  });

  it("T-ZT-009: [moderation] identity says no session, or refuses the token, or is broken", async () => {
    const unauthenticated = { error: { code: "E_UNAUTHENTICATED", message: "Please sign in.", requestId: "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e" } };
    const serviceAuth = { error: { code: "E_SERVICE_AUTH", message: "Service authentication failed.", requestId: "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e" } };
    await expect(new HttpIdentityClient({ baseUrl, token, fetchImpl: answer(401, unauthenticated) }).resolveSession("a=b")).rejects.toMatchObject({ code: "E_UNAUTHENTICATED" });
    await expect(new HttpIdentityClient({ baseUrl, token, fetchImpl: answer(401, serviceAuth) }).resolveSession("a=b")).rejects.toMatchObject({ code: "E_UPSTREAM" });
    await expect(new HttpIdentityClient({ baseUrl, token, fetchImpl: answer(500, "<html>") }).resolveSession("a=b")).rejects.toMatchObject({ code: "E_UPSTREAM" });
  });

  it("T-ZT-001: [moderation] the client sends the link token, the cookie and a fixed path, and never puts the cookie in the URL", async () => {
    const seen: { url: string; method: string; headers: Headers; body: unknown }[] = [];
    const spy: typeof fetch = async (input, init) => {
      seen.push({ url: String(input), method: init?.method ?? "GET", headers: new Headers(init?.headers), body: init?.body });
      return new Response(JSON.stringify(sessionExample), { status: 200 });
    };
    await new HttpIdentityClient({ baseUrl, token, fetchImpl: spy }).resolveSession("session=abc");
    expect(seen[0]?.url).toBe("http://peer.test/internal/v1/session/resolve");
    expect(seen[0]?.method).toBe("POST");
    expect(seen[0]?.headers.get("authorization")).toBe(`Bearer ${token}`);
    expect(seen[0]?.body).toBe(JSON.stringify({ cookie: "session=abc" }));
  });
});

describe("the owner client (NF-ZT-05, NF-ZT-03, NF-FS-02)", () => {
  const catalogToken = "c".repeat(40);
  const communityToken = "m".repeat(40);
  const ordersToken = "o".repeat(40);
  const id = statusExample[0]?.id ?? "";
  const link = (t: string) => ({ baseUrl: "http://owner.test", token: t });

  it("T-ZT-001: [moderation] each owner gets its own token and only the fixed status path of its type, with only the status in the body", async () => {
    const seen: { url: string; method: string; token: string | null; body: unknown }[] = [];
    const spy: typeof fetch = async (input, init) => {
      seen.push({ url: String(input), method: init?.method ?? "GET", token: new Headers(init?.headers).get("authorization"), body: init?.body });
      const status = JSON.parse(String(init?.body)).status as string;
      return new Response(JSON.stringify({ id, status, holdReason: status === "blocked" ? "spam_model" : null }), { status: 200 });
    };
    const client = new HttpOwnerClient({ catalog: link(catalogToken), community: link(communityToken), orders: link(ordersToken), fetchImpl: spy });
    await client.setStatus({ sourceService: "catalog", sourceType: "listing", sourceId: id }, "published");
    await client.setStatus({ sourceService: "community", sourceType: "message", sourceId: id }, "blocked");
    await client.setStatus({ sourceService: "community", sourceType: "review", sourceId: id }, "published");
    await client.setStatus({ sourceService: "orders", sourceType: "order", sourceId: id }, "blocked");
    expect(seen.map((s) => [s.method, new URL(s.url).pathname, s.token])).toEqual([
      ["PATCH", `/internal/v1/listings/${id}/status`, `Bearer ${catalogToken}`],
      ["PATCH", `/internal/v1/messages/${id}/status`, `Bearer ${communityToken}`],
      ["PATCH", `/internal/v1/reviews/${id}/status`, `Bearer ${communityToken}`],
      ["PATCH", `/internal/v1/orders/${id}/status`, `Bearer ${ordersToken}`],
    ]);
    expect(seen.map((s) => s.body)).toEqual([JSON.stringify({ status: "published" }), JSON.stringify({ status: "blocked" }), JSON.stringify({ status: "published" }), JSON.stringify({ status: "blocked" })]);
  });

  it("T-ZT-009: [moderation] the contract examples of the status answer are accepted and a refusal or a broken body is not confirmed", async () => {
    const asked = { sourceService: "catalog" as const, sourceType: "listing" as const, sourceId: id };
    const published = statusExample.find((e) => e.status === "published");
    const blocked = statusExample.find((e) => e.status === "blocked");
    await expect(new HttpOwnerClient({ catalog: link(token), community: link(token), orders: link(token), fetchImpl: answer(200, published) }).setStatus(asked, "published")).resolves.toBeUndefined();
    await expect(new HttpOwnerClient({ catalog: link(token), community: link(token), orders: link(token), fetchImpl: answer(200, blocked) }).setStatus(asked, "blocked")).resolves.toBeUndefined();
    for (const response of [answer(200, blocked), answer(200, "nope"), answer(500, "<html>"), answer(403, { error: { code: "E_FORBIDDEN", message: "x", requestId: "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e" } })]) {
      const client = new HttpOwnerClient({ catalog: link(token), community: link(token), orders: link(token), fetchImpl: response });
      await expect(client.setStatus(asked, "published")).rejects.toMatchObject({ code: "E_UPSTREAM" });
    }
  });

  it("T-SEC-002: [moderation] an owner answer with an extra field, a wrong type or another id is reported as unavailable", async () => {
    const asked = { sourceService: "catalog" as const, sourceType: "listing" as const, sourceId: id };
    const bad: unknown[] = [{ id, status: "published", holdReason: null, extra: 1 }, { id, status: "done", holdReason: null }, { id: 5, status: "published", holdReason: null }, { id: "3f2b8c1e-5a0d-4e7b-9c36-0d1a2b3c4d5e", status: "published", holdReason: null }];
    for (const body of bad) {
      const client = new HttpOwnerClient({ catalog: link(token), community: link(token), orders: link(token), fetchImpl: answer(200, body) });
      await expect(client.setStatus(asked, "published"), JSON.stringify(body)).rejects.toMatchObject({ code: "E_UPSTREAM" });
    }
  });

  it("T-FS-003: [moderation] an owner that does not answer fails after 2000 ms", async () => {
    vi.useFakeTimers();
    let settled: unknown;
    const client = new HttpOwnerClient({ catalog: link(token), community: link(token), orders: link(token), fetchImpl: hanging });
    const pending = client.setStatus({ sourceService: "catalog", sourceType: "listing", sourceId: id }, "blocked").catch((error: unknown) => {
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
