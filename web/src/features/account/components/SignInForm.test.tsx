import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SignInForm } from "./SignInForm";

const describedBy = (element: HTMLElement): string =>
  (element.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ");

describe("sign-in form labels and errors (NF-A11Y-03)", () => {
  it("T-A11Y-013 each input is found by its label and has autocomplete set", () => {
    render(<SignInForm onSubmit={vi.fn()} />);
    const email = screen.getByLabelText(/^email/i);
    const password = screen.getByLabelText(/^password/i);
    expect(email.getAttribute("autocomplete")).toBe("email");
    expect(password.getAttribute("autocomplete")).toBe("current-password");
    expect(password.getAttribute("type")).toBe("password");
    expect(screen.getAllByText(/required/i).length).toBeGreaterThanOrEqual(2);
  });

  it("T-A11Y-013 an empty submit links each error to its input and lists the errors in an alert", () => {
    const onSubmit = vi.fn();
    render(<SignInForm onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    const email = screen.getByLabelText(/^email/i);
    const password = screen.getByLabelText(/^password/i);
    expect(email.getAttribute("aria-invalid")).toBe("true");
    expect(describedBy(email)).toContain("Error: Enter your email address.");
    expect(describedBy(password)).toContain("Error: Enter your password.");
    const summary = screen.getByRole("alert");
    expect(summary.textContent).toContain("Enter your email address.");
    expect(screen.getByRole("link", { name: "Enter your email address." }).getAttribute("href")).toBe(`#${email.id}`);
    expect(document.activeElement).toBe(summary);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("T-A11Y-013 a malformed email gets its own error and a valid form calls onSubmit once", () => {
    const onSubmit = vi.fn();
    render(<SignInForm onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText(/^email/i), { target: { value: "not-an-email" } });
    fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: "a long enough password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(describedBy(screen.getByLabelText(/^email/i))).toContain("Error: Enter an email address like name@example.com.");
    fireEvent.change(screen.getByLabelText(/^email/i), { target: { value: "ana@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({ email: "ana@example.com", password: "a long enough password" });
  });
});

describe("sign-in form limits and service messages (F-WEB-02)", () => {
  it("T-WEB-005 a password over 128 characters is refused before any call", () => {
    const onSubmit = vi.fn();
    render(<SignInForm onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText(/^email/i), { target: { value: "ana@example.com" } });
    fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: "p".repeat(129) } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(describedBy(screen.getByLabelText(/^password/i))).toContain("Error: Use at most 128 characters.");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("T-WEB-006 a message from the service is shown as text in an alert", () => {
    render(<SignInForm onSubmit={vi.fn()} serverError="Email or password is not correct." />);
    expect(screen.getByRole("alert").textContent).toBe("Email or password is not correct.");
  });
});
