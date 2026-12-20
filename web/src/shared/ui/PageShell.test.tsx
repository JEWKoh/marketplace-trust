import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PageShell } from "./PageShell";

describe("page shell (F-WEB-01)", () => {
  it("T-WEB-001 the banner text is present", () => {
    render(<PageShell>Page text</PageShell>);
    expect(screen.getByText("Demo store: no real payments, sample data")).toBeTruthy();
  });

  it("T-WEB-001 the shell has a header, a main landmark with the page, and a footer with the demo note", () => {
    render(<PageShell>Page text</PageShell>);
    expect(screen.getByRole("banner")).toBeTruthy();
    expect(screen.getByRole("main").textContent).toContain("Page text");
    const footer = screen.getByRole("contentinfo");
    expect(footer.textContent).toContain("This is a demo. No real payments.");
    for (const name of ["About this demo", "Limitations", "Data attribution"]) {
      expect(screen.getByRole("link", { name })).toBeTruthy();
    }
  });

  it("T-WEB-001 the skip link is the first focusable element and points at the main content", () => {
    render(<PageShell>Page text</PageShell>);
    const focusable = screen.getAllByRole("link").concat(screen.getAllByRole("button"));
    const first = focusable.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))[0];
    expect(first?.textContent).toBe("Skip to main content");
    expect(first?.getAttribute("href")).toBe("#main-content");
    expect(screen.getByRole("main").id).toBe("main-content");
  });

  it("T-A11Y-005 exactly one polite status region exists", () => {
    render(<PageShell>Page text</PageShell>);
    const regions = screen.getAllByRole("status");
    expect(regions).toHaveLength(1);
    expect(regions[0]?.getAttribute("aria-live")).toBe("polite");
  });
});
