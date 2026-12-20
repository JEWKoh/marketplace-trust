import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ getAccountState: vi.fn(), isIdentityUp: vi.fn() }));
vi.mock("@/server/session", () => session);

import BecomeSellerPage from "./become-seller/page";
import SignInPage from "./sign-in/page";
import SignUpPage from "./sign-up/page";

beforeEach(() => {
  session.getAccountState.mockReset();
  session.isIdentityUp.mockReset();
  session.getAccountState.mockResolvedValue({ state: "signed-out" });
  session.isIdentityUp.mockResolvedValue(true);
});

describe("account pages (F-WEB-02, UIUX.md section 4)", () => {
  it("T-WEB-005 the sign-in page has one H1, the form and a link to sign-up", async () => {
    render(await SignInPage());
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Sign in");
    expect(screen.getByLabelText(/^email/i)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Create an account" }).getAttribute("href")).toBe("/sign-up");
  });

  it("F-WEB-02 with identity down the sign-in page shows the unavailable message and no form", async () => {
    session.isIdentityUp.mockResolvedValue(false);
    render(await SignInPage());
    expect(screen.getByText("Sign-in is not available right now. Try again later.")).toBeTruthy();
    expect(screen.queryByLabelText(/^password/i)).toBeNull();
  });

  it("F-WEB-02 the sign-up page has one H1, the form and a link to sign-in, and the same unavailable message", async () => {
    const { unmount } = render(await SignUpPage());
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Create an account");
    expect(screen.getByLabelText(/^name/i)).toBeTruthy();
    unmount();
    session.isIdentityUp.mockResolvedValue(false);
    render(await SignUpPage());
    expect(screen.getByText("Sign-in is not available right now. Try again later.")).toBeTruthy();
    expect(screen.queryByLabelText(/^password/i)).toBeNull();
  });

  it("F-WEB-02 a signed-in visitor sees who they are instead of the sign-in form", async () => {
    session.getAccountState.mockResolvedValue({ state: "signed-in", account: { displayName: "Ada Buyer", role: "buyer" } });
    render(await SignInPage());
    expect(screen.getByText("You are signed in as Ada Buyer.")).toBeTruthy();
    expect(screen.queryByLabelText(/^password/i)).toBeNull();
  });

  it("F-WEB-02 the become-seller page asks a signed-out visitor to sign in", async () => {
    render(await BecomeSellerPage());
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/sign-in");
    expect(screen.queryByRole("button", { name: "Become a seller" })).toBeNull();
  });

  it("F-WEB-02 a buyer gets the button, a seller and a moderator do not", async () => {
    session.getAccountState.mockResolvedValue({ state: "signed-in", account: { displayName: "Ada Buyer", role: "buyer" } });
    const { unmount } = render(await BecomeSellerPage());
    expect(screen.getByRole("button", { name: "Become a seller" })).toBeTruthy();
    unmount();
    session.getAccountState.mockResolvedValue({ state: "signed-in", account: { displayName: "Sam Seller", role: "seller" } });
    const second = render(await BecomeSellerPage());
    expect(screen.getByText("Your account is already a seller account.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Become a seller" })).toBeNull();
    second.unmount();
    session.getAccountState.mockResolvedValue({ state: "signed-in", account: { displayName: "Mo Mod", role: "moderator" } });
    render(await BecomeSellerPage());
    expect(screen.getByText("Moderator accounts cannot become seller accounts.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Become a seller" })).toBeNull();
  });
});
