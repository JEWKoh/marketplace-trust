import type { Metadata } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { getAccountState } from "../server/session";
import { AccountProvider } from "../shared/ui/AccountContext";
import { PageShell } from "../shared/ui/PageShell";
import { QueryProvider } from "../shared/ui/QueryProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Marketplace Trust", template: "%s | Marketplace Trust" },
  description: "A demo marketplace with no real payments. Listings are checked by small models and by people.",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Every request needs its own CSP nonce (proxy.ts), so pages are rendered per request.
  await connection();
  const state = await getAccountState();
  const account = state.state === "signed-in" ? state.account : null;
  return (
    <html lang="en">
      <body>
        <AccountProvider account={account}>
          <QueryProvider>
            <PageShell>{children}</PageShell>
          </QueryProvider>
        </AccountProvider>
      </body>
    </html>
  );
}
