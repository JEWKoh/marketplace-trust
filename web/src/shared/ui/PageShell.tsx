import type { ReactNode } from "react";
import { DemoBanner } from "./DemoBanner";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";
import { SkipLink } from "./SkipLink";
import { StatusProvider, StatusRegion } from "./StatusRegion";

/** Banner, skip link, header, main, footer and the one status region, on every page (F-WEB-01). */
export function PageShell({ children }: { children: ReactNode }) {
  return (
    <StatusProvider>
      <DemoBanner />
      <SkipLink />
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="page-width main-content">
        {children}
      </main>
      <SiteFooter />
      <StatusRegion />
    </StatusProvider>
  );
}
