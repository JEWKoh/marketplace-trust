"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Role } from "../../store/cart-store";

/** The account of the page, resolved on the server from the session cookie. Name and role only. */
export type HeaderAccount = { displayName: string; role: Role } | null;

/** Undefined means no server has said anything, as in a test that renders the header alone. */
const AccountContext = createContext<HeaderAccount | undefined>(undefined);

export function AccountProvider({ account, children }: { account: HeaderAccount; children: ReactNode }) {
  return <AccountContext.Provider value={account}>{children}</AccountContext.Provider>;
}

export function useAccount(): HeaderAccount | undefined {
  return useContext(AccountContext);
}
