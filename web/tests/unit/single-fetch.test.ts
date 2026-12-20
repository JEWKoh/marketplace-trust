import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const src = path.resolve(import.meta.dirname, "..", "..", "src");
const read = (relative: string): string => fs.readFileSync(path.join(src, relative), "utf8");

/** Pages and views that show server data. Each fetches on the server and has no browser copy of that data (NF-ST-05). */
const serverRendered = [
  "app/page.tsx",
  "app/c/[slug]/page.tsx",
  "app/search/page.tsx",
  "app/p/[id]/page.tsx",
  "app/s/[id]/page.tsx",
  "app/sell/page.tsx",
  "app/sell/[id]/page.tsx",
  "app/dashboard/page.tsx",
  "app/dashboard/orders/page.tsx",
  "app/orders/page.tsx",
  "app/orders/[id]/page.tsx",
  "features/browse/components/HomeView.tsx",
  "features/browse/components/CategoryView.tsx",
  "features/browse/components/SearchView.tsx",
  "features/browse/components/SellerProfileView.tsx",
  "features/product/components/ProductView.tsx",
  "features/sell/components/SellView.tsx",
  "features/sell/components/DashboardListingsView.tsx",
  "features/sell/components/EditListingView.tsx",
  "features/orders/components/OrderHistoryView.tsx",
  "features/orders/components/OrderDetailView.tsx",
  "features/orders/components/SellerOrdersView.tsx",
];

describe("server components fetch on the server (NF-ST-05)", () => {
  it("T-ST-005 a page or view that fetches data is a server component with no query, no store and no browser fetch", () => {
    for (const file of serverRendered) {
      const text = read(file);
      expect(text, file).not.toMatch(/^["']use client["']/m);
      expect(text, file).not.toMatch(/react-query|useQuery|useSuspenseQuery|useQueryClient|zustand|useEffect|useState/);
      expect(text, file).not.toMatch(/(?<![.\w$])fetch\s*\(/);
    }
  });

  it("T-ST-005 the catalog query keys do not exist, so no browser hook can refetch page data", () => {
    expect(read("hooks/query-keys.ts")).not.toMatch(/listing|catalog|search|categor/i);
  });

  it("T-ST-005 the pages call the catalog through the server client only", () => {
    for (const file of serverRendered.filter((name) => name.startsWith("app/"))) {
      expect(read(file), file).toMatch(/getMarketplaceClient|server\/marketplace/);
    }
  });
});
