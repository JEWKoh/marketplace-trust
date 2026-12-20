import { cookies } from "next/headers";
import { createHttpMarketplaceClient } from "./clients/http-marketplace-client";
import { createIdentityClient, type IdentityClient } from "./clients/identity-client";
import type { Role } from "../store/cart-store";

export type Account = { displayName: string; role: Role };

/** signed-out: no valid session. unavailable: identity could not be asked, so pages show the signed-out view and a notice. */
export type AccountState = { state: "signed-in"; account: Account } | { state: "signed-out" } | { state: "unavailable" };

let identity: IdentityClient | undefined;
/** One identity client for the web server. */
export function getIdentityClient(): IdentityClient {
  identity ??= createIdentityClient();
  return identity;
}

/** Asks identity who the cookie belongs to. Without a cookie identity is not called. Nothing is cached, so a sign-out takes effect at once. */
export async function resolveAccount(cookieHeader: string | undefined, client: IdentityClient): Promise<AccountState> {
  if (cookieHeader === undefined || cookieHeader === "") return { state: "signed-out" };
  const result = await client.resolveSession(cookieHeader);
  if (result.kind === "ok") return { state: "signed-in", account: { displayName: result.data.displayName, role: result.data.role } };
  return result.kind === "unavailable" ? { state: "unavailable" } : { state: "signed-out" };
}

/** The cookie header of the current request, or undefined when it has none. Server components only. */
export async function getRequestCookie(): Promise<string | undefined> {
  const header = (await cookies()).toString();
  return header === "" ? undefined : header;
}

/** The account of the current request, read from its cookies. Server components only. */
export async function getAccountState(): Promise<AccountState> {
  return resolveAccount(await getRequestCookie(), getIdentityClient());
}

/** False when identity does not answer its health check. */
export async function isIdentityUp(): Promise<boolean> {
  return (await createHttpMarketplaceClient().getServiceHealth("identity")).kind === "ok";
}
