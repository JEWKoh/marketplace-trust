import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { fakeCategories, fakePictures } from "../../../shared/lib/fake-catalog-data";
import { SellForm } from "./SellForm";

const choices = { categories: fakeCategories, pictures: fakePictures };

const describedBy = (element: HTMLElement): string =>
  (element.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ");

describe("sell form labels and errors (NF-A11Y-03)", () => {
  it("T-A11Y-013 each input is found by its label", () => {
    render(<SellForm {...choices} onSubmit={vi.fn()} />);
    expect(screen.getByLabelText(/^title/i)).toBeTruthy();
    expect(screen.getByLabelText(/^description/i).tagName).toBe("TEXTAREA");
    expect(screen.getByLabelText(/^price/i)).toBeTruthy();
    expect(screen.getByLabelText(/^category/i).tagName).toBe("SELECT");
    expect(screen.getByRole("radiogroup", { name: /^picture/i })).toBeTruthy();
  });

  it("T-A11Y-013 an empty submit links an error to each input", () => {
    const onSubmit = vi.fn();
    render(<SellForm {...choices} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole("button", { name: "Create listing" }));
    expect(describedBy(screen.getByLabelText(/^title/i))).toContain("Error: Enter a title.");
    expect(describedBy(screen.getByLabelText(/^description/i))).toContain("Error: Enter a description.");
    expect(describedBy(screen.getByLabelText(/^price/i))).toContain("Error: Enter a price between $1.00 and $10000.00.");
    expect(screen.getByRole("link", { name: "Choose a picture." })).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("T-A11Y-013 the field caps from the shared constants are shown as errors", () => {
    render(<SellForm {...choices} onSubmit={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/^title/i), { target: { value: "t".repeat(81) } });
    fireEvent.change(screen.getByLabelText(/^description/i), { target: { value: "d".repeat(2001) } });
    fireEvent.change(screen.getByLabelText(/^price/i), { target: { value: "10000.01" } });
    fireEvent.click(screen.getByRole("button", { name: "Create listing" }));
    expect(describedBy(screen.getByLabelText(/^title/i))).toContain("Use at most 80 characters.");
    expect(describedBy(screen.getByLabelText(/^description/i))).toContain("Use at most 2000 characters.");
    expect(describedBy(screen.getByLabelText(/^price/i))).toContain("Error:");
  });

  it("T-A11Y-013 a valid form passes the price in cents", () => {
    const onSubmit = vi.fn();
    render(<SellForm {...choices} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText(/^title/i), { target: { value: "Desk lamp" } });
    fireEvent.change(screen.getByLabelText(/^description/i), { target: { value: "A small lamp." } });
    fireEvent.change(screen.getByLabelText(/^price/i), { target: { value: "18.00" } });
    fireEvent.change(screen.getByLabelText(/^category/i), { target: { value: "home" } });
    fireEvent.click(screen.getByRole("radio", { name: "Lamp" }));
    fireEvent.click(screen.getByRole("button", { name: "Create listing" }));
    expect(onSubmit).toHaveBeenCalledWith({ title: "Desk lamp", description: "A small lamp.", priceCents: 1800, categorySlug: "home", pictureKey: "lamp" });
  });
});
