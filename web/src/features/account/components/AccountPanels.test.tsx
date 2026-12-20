import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BecomeSellerPanel } from "./BecomeSellerPanel";
import { SignInPanel } from "./SignInPanel";
import { SignUpPanel } from "./SignUpPanel";

const requestId = "6f1c6d62-9d56-4d4b-8d3e-1f2f6e2a9b11";
const refusal = (status: number, code: string, message: string): Response => Response.json({ error: { code, message, requestId } }, { status });
const user = { user: { id: "u1", displayName: "Ada Buyer", role: "buyer" } };

function stubFetch(answer: () => Response | Promise<Response>) {
  const spy = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => answer());
  vi.stubGlobal("fetch", spy);
  return spy;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("sign-in panel (F-WEB-02)", () => {
  it("T-WEB-006 a wrong password shows the generic message and does not continue", async () => {
    const spy = stubFetch(() => refusal(401, "E_UNAUTHENTICATED", "Email or password is not correct."));
    const onDone = vi.fn();
    render(<SignInPanel onDone={onDone} />);
    fireEvent.change(screen.getByLabelText(/^email/i), { target: { value: "ada@example.com" } });
    fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: "wrong password here" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Email or password is not correct.");
    expect(onDone).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toMatch(/stack|token|E_UNAUTHENTICATED/);
    const [url, init] = spy.mock.calls[0] ?? [];
    expect(String(url)).toBe("/api/sign-in");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ email: "ada@example.com", password: "wrong password here" });
  });

  it("T-WEB-004 a successful sign-in continues once and sends no password anywhere else", async () => {
    const spy = stubFetch(() => Response.json(user));
    const onDone = vi.fn();
    render(<SignInPanel onDone={onDone} />);
    fireEvent.change(screen.getByLabelText(/^email/i), { target: { value: "ada@example.com" } });
    fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: "correct horse battery" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(window.localStorage.length).toBe(0);
  });

  it("F-WEB-02 when the store cannot be reached the page says so and keeps nothing", async () => {
    stubFetch(() => {
      throw new TypeError("fetch failed");
    });
    render(<SignInPanel onDone={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/^email/i), { target: { value: "ada@example.com" } });
    fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: "correct horse battery" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Sign-in is not available right now. Try again later.");
    expect(window.localStorage.length).toBe(0);
  });

  it("F-WEB-02 an answer that is not an error body gives the same safe message, never its text", async () => {
    stubFetch(() => new Response("Error: secret stack at foo (bar.js:1)", { status: 500 }));
    render(<SignInPanel onDone={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/^email/i), { target: { value: "ada@example.com" } });
    fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: "correct horse battery" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Sign-in is not available right now. Try again later.");
    expect(document.body.textContent).not.toMatch(/secret|bar\.js/);
  });

  it("F-WEB-02 the panel links to the sign-up page", () => {
    render(<SignInPanel onDone={vi.fn()} />);
    expect(screen.getByRole("link", { name: "Create an account" }).getAttribute("href")).toBe("/sign-up");
  });
});

describe("sign-up panel (F-WEB-02)", () => {
  it("T-WEB-004 a completed form posts name, email and password to the web route and continues", async () => {
    const spy = stubFetch(() => Response.json(user, { status: 201 }));
    const onDone = vi.fn();
    render(<SignUpPanel onDone={onDone} />);
    fireEvent.change(screen.getByLabelText(/^name/i), { target: { value: "Ada Buyer" } });
    fireEvent.change(screen.getByLabelText(/^email/i), { target: { value: "ada@example.com" } });
    fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: "a long enough password" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    const [url, init] = spy.mock.calls[0] ?? [];
    expect(String(url)).toBe("/api/sign-up");
    expect(JSON.parse(String(init?.body))).toEqual({ name: "Ada Buyer", email: "ada@example.com", password: "a long enough password" });
  });

  it("F-WEB-02 a refusal of the service is shown with its safe message", async () => {
    stubFetch(() => refusal(409, "E_CONFLICT", "The account could not be created."));
    const onDone = vi.fn();
    render(<SignUpPanel onDone={onDone} />);
    fireEvent.change(screen.getByLabelText(/^name/i), { target: { value: "Ada Buyer" } });
    fireEvent.change(screen.getByLabelText(/^email/i), { target: { value: "ada@example.com" } });
    fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: "a long enough password" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect((await screen.findByRole("alert")).textContent).toBe("The account could not be created.");
    expect(onDone).not.toHaveBeenCalled();
  });

  it("F-WEB-02 the panel links to the sign-in page", () => {
    render(<SignUpPanel onDone={vi.fn()} />);
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/sign-in");
  });
});

describe("become-seller panel (F-WEB-02)", () => {
  it("F-WEB-02 the button posts to the web route and continues", async () => {
    const spy = stubFetch(() => Response.json({ userId: "u1", role: "seller", displayName: "Ada Buyer", createdAt: "2026-01-01T00:00:00.000Z" }));
    const onDone = vi.fn();
    render(<BecomeSellerPanel onDone={onDone} />);
    fireEvent.click(screen.getByRole("button", { name: "Become a seller" }));
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(String(spy.mock.calls[0]?.[0])).toBe("/api/become-seller");
    expect(spy.mock.calls[0]?.[1]?.method).toBe("POST");
  });

  it("F-WEB-02 a refusal shows the safe message", async () => {
    stubFetch(() => refusal(403, "E_FORBIDDEN", "You are not allowed to do this."));
    render(<BecomeSellerPanel onDone={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Become a seller" }));
    expect((await screen.findByRole("alert")).textContent).toBe("You are not allowed to do this.");
  });
});
