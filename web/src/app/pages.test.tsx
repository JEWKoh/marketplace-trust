import fs from "node:fs";
import path from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ErrorPage from "./error";
import { HomeView } from "../features/browse";
import { FakeMarketplaceClient } from "../shared/lib/fake-marketplace-client";
import Loading from "./loading";

describe("pages and states (F-WEB-01, UIUX section 5)", () => {
  it("T-WEB-001 the root layout wraps every page in the page shell", () => {
    const layout = fs.readFileSync(path.join(import.meta.dirname, "layout.tsx"), "utf8");
    expect(layout).toMatch(/<PageShell>/);
    expect(layout).toMatch(/lang="en"/);
  });

  it("F-WEB-01 the home page has one H1 and the trust note", async () => {
    render(await HomeView({ client: new FakeMarketplaceClient() }));
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByText("Listings are checked by small models and by people.")).toBeTruthy();
  });

  it("F-WEB-01 the loading state says Loading", () => {
    render(<Loading />);
    expect(screen.getByText("Loading")).toBeTruthy();
  });

  it("F-WEB-01 the error state shows a safe message and a retry button, and nothing from the error", () => {
    const reset = vi.fn();
    render(<ErrorPage error={Object.assign(new Error("secret upstream body token=abc"), { digest: "d" })} reset={reset} />);
    expect(screen.getByText("This part of the store is not available right now.")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/secret|token/);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(reset).toHaveBeenCalledTimes(1);
  });
});
