import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProductCard } from "../index";

const id = "6f1c6d62-9d56-4d4b-8d3e-1f2f6e2a9b11";

describe("built-in pictures on a card (F-WEB-21)", () => {
  it("T-WEB-049 the img shows the catalog alt text and points at the SVG file of its key", () => {
    render(<ProductCard id={id} title="Stoneware Mug" priceCents={1800} sellerName="Sana" pictureKey="mug" pictureAlt="A round stoneware mug with a handle" rating={null} />);
    const picture = screen.getByRole("img", { name: "A round stoneware mug with a handle" });
    expect(picture.tagName).toBe("IMG");
    expect(picture.getAttribute("src")).toBe("/pictures/mug.svg");
  });
});
