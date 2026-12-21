import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { addToCart, signInSeeded } from "./proof-helpers.js";

// Every page of UIUX.md section 4 at the three widths (NF-A11Y-05). No accessibility compliance is claimed.
export const widths = [320, 768, 1280] as const;

export interface PageToCheck {
  label: string;
  /** Opens the page, signed in when it needs a role, and returns the route that was reached. */
  open: (page: Page) => Promise<string>;
}

const hrefOf = async (page: Page, selector: string): Promise<string> => {
  const href = await page.locator(selector).first().getAttribute("href");
  if (href === null) throw new Error(`No link found for ${selector}`);
  return href;
};

/** Public pages, then the pages of a buyer, a seller and a moderator. */
export const pagesByRole: Record<"visitor" | "buyer" | "seller" | "moderator", PageToCheck[]> = {
  visitor: [
    { label: "Home", open: async (page) => (await page.goto("/"), "/") },
    { label: "Category", open: async (page) => (await page.goto("/c/outdoors"), "/c/outdoors") },
    { label: "Search results", open: async (page) => (await page.goto("/search?q=mug"), "/search") },
    {
      label: "Product detail",
      open: async (page) => {
        await page.goto("/search?q=Stoneware");
        const href = await hrefOf(page, 'a[href^="/p/"]');
        await page.goto(href);
        return "/p/{id}";
      },
    },
    {
      label: "Seller profile",
      open: async (page) => {
        await page.goto("/search?q=Stoneware");
        await page.goto(await hrefOf(page, 'a[href^="/p/"]'));
        await page.goto(await hrefOf(page, 'a[href^="/s/"]'));
        return "/s/{id}";
      },
    },
    { label: "Sign in", open: async (page) => (await page.goto("/sign-in"), "/sign-in") },
    { label: "Sign up", open: async (page) => (await page.goto("/sign-up"), "/sign-up") },
  ],
  buyer: [
    {
      label: "Cart",
      open: async (page) => {
        await signInSeeded(page, "buyer1@example.test", "Bea Buyer");
        await addToCart(page, "Stoneware", "Stoneware Mug");
        await page.goto("/cart");
        return "/cart";
      },
    },
    { label: "Checkout", open: async (page) => (await page.goto("/checkout"), "/checkout") },
    { label: "Order history", open: async (page) => (await page.goto("/orders"), "/orders") },
    {
      label: "Order confirmation",
      open: async (page) => {
        await page.goto("/orders");
        await page.goto(await hrefOf(page, 'a[href^="/orders/"]'));
        return "/orders/{id}";
      },
    },
    { label: "Sell (buyer view)", open: async (page) => (await page.goto("/sell"), "/sell") },
    { label: "Inbox", open: async (page) => (await page.goto("/inbox"), "/inbox") },
  ],
  seller: [
    {
      label: "Sell",
      open: async (page) => {
        await signInSeeded(page, "seller1@example.test", "Sana Seller");
        await page.goto("/sell");
        return "/sell";
      },
    },
    { label: "Seller dashboard", open: async (page) => (await page.goto("/dashboard"), "/dashboard") },
  ],
  moderator: [
    {
      label: "Moderator queue",
      open: async (page) => {
        await signInSeeded(page, "moderator1@example.test", "Mia Moderator");
        await page.goto("/moderation");
        return "/moderation";
      },
    },
  ],
};

/** Runs axe on the open page and returns one line for each violation. */
export async function axeViolations(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return results.violations.map((violation) => `${violation.id}: ${violation.help} (${violation.nodes.length} nodes)`);
}

/** Opens each page of one role at each width and expects no violations. Returns the number of checks made. */
export async function expectNoViolations(page: Page, pages: PageToCheck[]): Promise<number> {
  let checks = 0;
  for (const entry of pages) {
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      const route = await entry.open(page);
      await expect(page.getByRole("main")).toBeAttached();
      expect(await axeViolations(page), `${entry.label} ${route} at ${width} px`).toEqual([]);
      checks += 1;
    }
  }
  return checks;
}
