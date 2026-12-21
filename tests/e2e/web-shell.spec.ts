import { expect, test, type Page } from "@playwright/test";
import { followsVisually, type FocusBox } from "./reading-order.js";

const widths = [320, 768, 1280] as const;
const uuid = "6f1c6d62-9d56-4d4b-8d3e-1f2f6e2a9b11";
const pages = ["/", "/p/not-a-uuid", `/p/${uuid}`, "/no-such-page"];

/** The name a screen reader would use for the focused element, taken from the DOM. */
async function focusedName(page: Page): Promise<string> {
  return page.evaluate(() => {
    const element = document.activeElement;
    if (!(element instanceof HTMLElement)) return "";
    const label = element.getAttribute("aria-label");
    if (label !== null) return label;
    if (element instanceof HTMLInputElement && element.labels?.[0]) return element.labels[0].textContent?.trim() ?? "";
    return element.textContent?.trim() ?? "";
  });
}

test.describe("web shell in a real browser (F-WEB-01, NF-A11Y-02, NF-A11Y-04)", () => {
  test("T-WEB-002 the skip link has focus after one Tab press", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    expect(await focusedName(page)).toBe("Skip to main content");
    await expect(page.getByRole("link", { name: "Skip to main content" })).toBeInViewport();
  });

  test("T-WEB-003 at 320 px the document is as wide as the viewport", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto("/");
    const widthsSeen = await page.evaluate(() => ({ document: document.documentElement.scrollWidth, viewport: window.innerWidth }));
    expect(widthsSeen.document).toBe(widthsSeen.viewport);
    await expect(page.getByRole("button", { name: "Menu" })).toBeVisible();
    await expect(page.getByRole("link", { name: /^Cart, / })).toBeVisible();
  });

  test("T-A11Y-003 focus follows the visual order and every stop shows a ring", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    // The page streams in behind the "Loading" skeleton. Wait for the real content first: when it replaces the skeleton, the focused
    // element is replaced and focus falls back to the body (D-99).
    await expect(page.getByRole("heading", { level: 1, name: "Welcome to Marketplace Trust" })).toBeVisible();
    await expect(page.getByRole("main")).not.toContainText("Loading");
    // The home page is HomeView: after the header come the category links, then one title link per listing card, then the footer.
    const categoryLinks = await page.locator('nav[aria-label="Categories"] a').allInnerTexts();
    const titleLinks = await page.locator("article.product-card h3 a").allInnerTexts();
    expect(categoryLinks.length).toBeGreaterThan(0);
    expect(titleLinks.length).toBeGreaterThan(0);
    const expected = ["Skip to main content", "Marketplace Trust", "Search the shop", "Search", "Cart, 0 items", "Sign in", ...categoryLinks.map((name) => name.trim()), ...titleLinks.map((name) => name.trim()), "About this demo", "Limitations", "Data attribution"];
    const seen: string[] = [];
    const boxes: FocusBox[] = [];
    for (let step = 0; step < expected.length; step += 1) {
      await page.keyboard.press("Tab");
      seen.push(await focusedName(page));
      const ring = await page.evaluate(() => {
        const style = getComputedStyle(document.activeElement as Element);
        const box = (document.activeElement as Element).getBoundingClientRect();
        return { width: style.outlineWidth, style: style.outlineStyle, offset: style.outlineOffset, top: box.top + window.scrollY, height: box.height, left: box.left + window.scrollX };
      });
      expect(ring.style, seen.at(-1)).not.toBe("none");
      expect(ring.width, seen.at(-1)).toBe("3px");
      expect(ring.offset, seen.at(-1)).toBe("2px");
      boxes.push({ top: ring.top, height: ring.height, left: ring.left });
    }
    expect(seen).toEqual(expected);
    // Reading order: a stop is never above the previous one by more than a row, and never left of it on the same row going back.
    // Positions are page positions (scroll added), because Tab scrolls the focused stop into view and a screen position then looks like a jump up. Rows are told apart by the vertical ranges of the boxes (D-98).
    for (let i = 1; i < boxes.length; i += 1) {
      const prev = boxes[i - 1] as FocusBox;
      const next = boxes[i] as FocusBox;
      expect(followsVisually(prev, next), `${expected[i]} follows ${expected[i - 1]} visually: ${JSON.stringify({ prev, next })}`).toBe(true);
    }
  });

  test("T-A11Y-004 every control is at least 44 by 44 px", async ({ page }) => {
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      for (const url of pages) {
        await page.goto(url);
        const small = await page.evaluate(() => {
          const found: string[] = [];
          for (const element of document.querySelectorAll("a, button, input, select, textarea, summary")) {
            if (element.closest("p, li > p")) continue; // inline links in text are exempt
            const box = element.getBoundingClientRect();
            const style = getComputedStyle(element);
            if (box.width === 0 || box.height === 0 || style.visibility === "hidden" || style.display === "none") continue;
            if (element.textContent?.startsWith("Skip to")) continue; // measured when focused below
            if (box.width < 44 || box.height < 44) found.push(`${element.tagName} ${element.textContent?.trim()} ${Math.round(box.width)}x${Math.round(box.height)}`);
          }
          return found;
        });
        expect(small, `${url} at ${width}`).toEqual([]);
        await page.keyboard.press("Tab");
        const skip = await page.evaluate(() => {
          const box = (document.activeElement as Element).getBoundingClientRect();
          return { width: box.width, height: box.height };
        });
        expect(skip.width).toBeGreaterThanOrEqual(44);
        expect(skip.height).toBeGreaterThanOrEqual(44);
      }
    }
  });

  test("T-A11Y-007 no page scrolls sideways at 320, 768 and 1280 px", async ({ page }) => {
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      for (const url of pages) {
        await page.goto(url);
        const scroll = await page.evaluate(() => ({ document: document.documentElement.scrollWidth, viewport: window.innerWidth }));
        expect(scroll.document, `${url} at ${width}`).toBeLessThanOrEqual(scroll.viewport);
      }
    }
  });
});
