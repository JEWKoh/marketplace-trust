import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SignUpForm } from "./SignUpForm";

const describedBy = (element: HTMLElement): string =>
  (element.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ");

const fill = (name: string, email: string, password: string): void => {
  fireEvent.change(screen.getByLabelText(/^name/i), { target: { value: name } });
  fireEvent.change(screen.getByLabelText(/^email/i), { target: { value: email } });
  fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: password } });
};

describe("sign-up form (F-WEB-02)", () => {
  it("T-WEB-005 each input is found by its label and the password field allows a password manager", () => {
    render(<SignUpForm onSubmit={vi.fn()} />);
    expect(screen.getByLabelText(/^name/i).getAttribute("autocomplete")).toBe("name");
    expect(screen.getByLabelText(/^email/i).getAttribute("autocomplete")).toBe("email");
    const password = screen.getByLabelText(/^password/i);
    expect(password.getAttribute("type")).toBe("password");
    expect(password.getAttribute("autocomplete")).toBe("new-password");
    expect(describedBy(password)).toContain("At least 12 characters");
  });

  it("T-WEB-005 an invalid email is tied to its field with aria-describedby and listed in an alert", () => {
    const onSubmit = vi.fn();
    render(<SignUpForm onSubmit={onSubmit} />);
    fill("Ada", "not-an-email", "a long enough password");
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    const email = screen.getByLabelText(/^email/i);
    expect(email.getAttribute("aria-invalid")).toBe("true");
    expect(describedBy(email)).toContain("Error: Enter an email address like name@example.com.");
    expect(screen.getByRole("alert").textContent).toContain("Enter an email address like name@example.com.");
    expect(screen.getByRole("link", { name: "Enter an email address like name@example.com." }).getAttribute("href")).toBe(`#${email.id}`);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("T-WEB-005 an empty submit gives an error for the name, the email and the password", () => {
    render(<SignUpForm onSubmit={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(describedBy(screen.getByLabelText(/^name/i))).toContain("Error: Enter your name.");
    expect(describedBy(screen.getByLabelText(/^email/i))).toContain("Error: Enter your email address.");
    expect(describedBy(screen.getByLabelText(/^password/i))).toContain("Error: Enter a password.");
  });

  it("T-WEB-005 a password of 11 characters, a name over 60 and a password over 128 are refused before any call", () => {
    const onSubmit = vi.fn();
    render(<SignUpForm onSubmit={onSubmit} />);
    fill("Ada", "ada@example.com", "a".repeat(11));
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(describedBy(screen.getByLabelText(/^password/i))).toContain("Error: Use at least 12 characters.");
    fill("n".repeat(61), "ada@example.com", "a".repeat(129));
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(describedBy(screen.getByLabelText(/^name/i))).toContain("Error: Use at most 60 characters.");
    expect(describedBy(screen.getByLabelText(/^password/i))).toContain("Error: Use at most 128 characters.");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("F-WEB-02 valid input calls onSubmit once with the trimmed name and email, and the password unchanged", () => {
    const onSubmit = vi.fn();
    render(<SignUpForm onSubmit={onSubmit} />);
    fill("  Ada Buyer ", " ada@example.com ", "  a long enough password ");
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({ name: "Ada Buyer", email: "ada@example.com", password: "  a long enough password " });
  });

  it("F-WEB-02 a message from the service is shown as text in an alert", () => {
    render(<SignUpForm onSubmit={vi.fn()} serverError="The account could not be created." />);
    expect(screen.getByRole("alert").textContent).toBe("The account could not be created.");
  });
});
