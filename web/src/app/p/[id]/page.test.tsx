import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/session", () => ({ getRequestCookie: async () => undefined }));

import NotFound from "../../not-found";
import ProductPage from "./page";

const params = (id: string) => ({ params: Promise.resolve({ id }) });

describe("URL parameters are untrusted (NF-ZT-08)", () => {
  it("T-ZT-016 a param that is not a UUID gives the not-found response", async () => {
    for (const id of ["abc", "1", "../../etc/passwd", "6f1c6d62-9d56-4d4b-8d3e-1f2f6e2a9b1", "<script>"]) {
      await expect(ProductPage(params(id)), id).rejects.toMatchObject({ digest: expect.stringContaining("404") });
    }
  });

  it("T-ZT-016 the not-found page says so and offers Home and Search", () => {
    render(<NotFound />);
    expect(screen.getByRole("heading", { level: 1, name: "We could not find that page." })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Home" }).getAttribute("href")).toBe("/");
    expect(screen.getByRole("link", { name: "Search" }).getAttribute("href")).toBe("/search");
  });

  it("T-ZT-016 a UUID passes the check, and with no catalog connected the page shows the unavailable state", async () => {
    const page = await ProductPage(params("6f1c6d62-9d56-4d4b-8d3e-1f2f6e2a9b11"));
    render(page);
    expect(screen.getByText("This part of the store is not available right now.")).toBeTruthy();
  });
});
