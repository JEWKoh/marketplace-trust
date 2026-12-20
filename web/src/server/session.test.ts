import { describe, expect, it, vi } from "vitest";
import type { IdentityClient } from "./clients/identity-client";
import { resolveAccount } from "./session";

const me = { userId: "u1", role: "seller" as const, displayName: "Ada Buyer", createdAt: "2026-01-01T00:00:00.000Z" };

function identity(result: Awaited<ReturnType<IdentityClient["resolveSession"]>>) {
  const resolveSession = vi.fn(async (_cookie: string) => result);
  return { resolveSession } as unknown as IdentityClient & { resolveSession: typeof resolveSession };
}

describe("account of the page (F-WEB-02)", () => {
  it("F-WEB-02 a cookie that resolves gives the name and role only", async () => {
    const client = identity({ kind: "ok", data: me });
    expect(await resolveAccount("s=abc", client)).toEqual({ state: "signed-in", account: { displayName: "Ada Buyer", role: "seller" } });
    expect(client.resolveSession).toHaveBeenCalledWith("s=abc");
  });

  it("F-WEB-02 no cookie means signed out without a call to identity", async () => {
    const client = identity({ kind: "ok", data: me });
    expect(await resolveAccount("", client)).toEqual({ state: "signed-out" });
    expect(await resolveAccount(undefined, client)).toEqual({ state: "signed-out" });
    expect(client.resolveSession).not.toHaveBeenCalled();
  });

  it("F-WEB-02 a refusal means the signed-out view", async () => {
    const client = identity({ kind: "error", error: { code: "E_UNAUTHENTICATED", message: "Email or password is not correct." } });
    expect(await resolveAccount("s=abc", client)).toEqual({ state: "signed-out" });
  });

  it("F-WEB-02 identity down means the signed-out view with the unavailable flag", async () => {
    expect(await resolveAccount("s=abc", identity({ kind: "unavailable" }))).toEqual({ state: "unavailable" });
  });
});
