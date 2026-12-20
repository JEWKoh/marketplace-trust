import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProductCard } from "../index";

const id = "6f1c6d62-9d56-4d4b-8d3e-1f2f6e2a9b11";

describe("listing card (NF-A11Y-06)", () => {
  it("T-A11Y-010 the title is a link to the product and nothing in the card is a clickable div", () => {
    render(<ProductCard id={id} title="Desk lamp" priceCents={1800} sellerName="Ana" pictureKey="lamp" pictureAlt="A small brass desk lamp" rating={{ average: 4.5, count: 6 }} />);
    expect(screen.getByRole("link", { name: "Desk lamp" }).getAttribute("href")).toBe(`/p/${id}`);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.getByRole("img", { name: "A small brass desk lamp" })).toBeTruthy();
  });

  it("F-WEB-01 shows the price with two decimals, the seller and the rating as text", () => {
    render(<ProductCard id={id} title="Desk lamp" priceCents={1800} sellerName="Ana" pictureKey="lamp" pictureAlt="Lamp" rating={{ average: 4.5, count: 6 }} />);
    expect(screen.getByText("$18.00")).toBeTruthy();
    expect(screen.getByText("Ana")).toBeTruthy();
    expect(screen.getByText("4.5 out of 5, 6 reviews")).toBeTruthy();
  });

  it("F-WEB-01 a listing without reviews says so", () => {
    render(<ProductCard id={id} title="Desk lamp" priceCents={100} sellerName="Ana" pictureKey="lamp" pictureAlt="Lamp" rating={null} />);
    expect(screen.getByText("No reviews yet")).toBeTruthy();
    expect(screen.getByText("$1.00")).toBeTruthy();
  });
});
