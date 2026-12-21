import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { fakeSessionCookie } from "../../shared/lib/fake-catalog-data";
import { fakeModeratorId, fakeQueueItems } from "../../shared/lib/fake-moderation-data";
import { FakeMarketplaceClient } from "../../shared/lib/fake-marketplace-client";
import { StatusProvider, StatusRegion } from "../../shared/ui/StatusRegion";
import { AuditLogView, ModerationQueue, ModerationQueueView } from "./index";

const moderator = { state: "signed-in", account: { displayName: "Mona Moderator", role: "moderator" } } as const;
const buyer = { state: "signed-in", account: { displayName: "Bea Buyer", role: "buyer" } } as const;
const seller = { state: "signed-in", account: { displayName: "Sana Seller", role: "seller" } } as const;
const moderatorCookie = fakeSessionCookie(fakeModeratorId);
const [flaggedListing, blockedMessage, lowReview] = fakeQueueItems;

function shell(children: React.ReactNode) {
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <StatusProvider>
        {children}
        <StatusRegion />
      </StatusProvider>
    </QueryClientProvider>
  );
}

const firstPage = { items: [...fakeQueueItems], page: 1, pageSize: 20 as const, total: fakeQueueItems.length };
const rowOf = (text: string): HTMLElement => screen.getByText(text).closest("tr") as HTMLElement;

describe("moderator queue page (F-WEB-10 R1)", () => {
  it("F-WEB-10 R1 the open items show the source, priority, decision word, reason in words, scores as numbers with words and the text", async () => {
    const client = new FakeMarketplaceClient();
    render(shell(await ModerationQueueView({ client, state: moderator, cookie: moderatorCookie, page: 1 })));
    expect(screen.getByRole("heading", { level: 1, name: "Moderation queue" })).toBeTruthy();
    const listing = within(rowOf(flaggedListing!.text));
    expect(listing.getByText("Listing")).toBeTruthy();
    expect(listing.getByText("Normal priority")).toBeTruthy();
    expect(listing.getByText("Flag")).toBeTruthy();
    expect(listing.getByText(/Spam model/)).toBeTruthy();
    expect(listing.getByText("spam 0.93, very high")).toBeTruthy();
    const message = within(rowOf(blockedMessage!.text));
    expect(message.getByText("Block")).toBeTruthy();
    expect(message.getByText("Message")).toBeTruthy();
    const review = within(rowOf(lowReview!.text));
    expect(review.getByText("Low priority")).toBeTruthy();
    expect(review.getByText("Allow")).toBeTruthy();
    expect(review.getByText(/Stars and text disagree/)).toBeTruthy();
    expect(screen.getByText("3 open items")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Audit log" }).getAttribute("href")).toBe("/moderation/audit");
  });

  it("F-WEB-10 R1 the text is plain text: markup in it is shown and never becomes an element", async () => {
    const client = new FakeMarketplaceClient();
    const { container } = render(shell(await ModerationQueueView({ client, state: moderator, cookie: moderatorCookie, page: 1 })));
    expect(screen.getByText(blockedMessage!.text)).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
    expect(container.getElementsByTagName("script")).toHaveLength(0);
    expect(container.getElementsByTagName("img")).toHaveLength(0);
  });

  it("F-WEB-10 R1 an empty queue says so and offers the audit log", async () => {
    const client = new FakeMarketplaceClient({ queueItems: [] });
    render(shell(await ModerationQueueView({ client, state: moderator, cookie: moderatorCookie, page: 1 })));
    expect(screen.getByRole("heading", { level: 2, name: "The queue is empty" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Audit log" })).toBeTruthy();
  });

  it("F-WEB-10 R1 a queue that moderation cannot give shows the error state with a retry link", async () => {
    const client = new FakeMarketplaceClient({ unavailable: ["moderation"] });
    render(shell(await ModerationQueueView({ client, state: moderator, cookie: moderatorCookie, page: 2 })));
    expect(screen.getByText("This part of the store is not available right now.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Retry" }).getAttribute("href")).toBe("/moderation?page=2");
  });
});

describe("order items in the queue (F-WEB-22)", () => {
  const orderItem = {
    ...fakeQueueItems[0]!,
    id: "9a1e5c3a-0f1b-4d2e-8a77-000000000009",
    sourceService: "orders",
    sourceType: "order",
    ownerStatus: "held",
    text: "Order total 90.00, 1 item, fraud score 0.50",
    checks: {},
    reason: "fraud_cost_threshold",
  } as const;

  it("T-WEB-052 an order item shows the source Order, the total, the item count, the fraud score and the reason in words", async () => {
    const client = new FakeMarketplaceClient({ queueItems: [orderItem] });
    render(shell(await ModerationQueueView({ client, state: moderator, cookie: moderatorCookie, page: 1 })));
    const row = within(rowOf("Order total 90.00, 1 item, fraud score 0.50"));
    expect(row.getByText("Order")).toBeTruthy();
    expect(row.getByText("Flag")).toBeTruthy();
    expect(row.getByText("Fraud model, cost threshold")).toBeTruthy();
    expect(row.getByRole("button", { name: "Approve" })).toBeTruthy();
  });

  it("T-WEB-052 an order item shows no address", async () => {
    const client = new FakeMarketplaceClient({ queueItems: [orderItem] });
    const { container } = render(shell(await ModerationQueueView({ client, state: moderator, cookie: moderatorCookie, page: 1 })));
    expect(container.textContent).not.toMatch(/street|postcode|city|country|address/i);
  });
});

describe("moderator decisions (F-WEB-10 R2, NF-ST-04)", () => {
  it("F-WEB-10 R2 approve sends the item, the decision and the note, and the row leaves the list at once", async () => {
    let finish: (value: { ok: true; item: typeof flaggedListing }) => void = () => {};
    const decide = vi.fn(() => new Promise<{ ok: true; item: typeof flaggedListing }>((resolve) => (finish = resolve)));
    render(shell(<ModerationQueue initial={firstPage} decide={decide as never} />));
    fireEvent.change(within(rowOf(flaggedListing!.text)).getByLabelText(/^Note/), { target: { value: "Looks fine" } });
    fireEvent.click(within(rowOf(flaggedListing!.text)).getByRole("button", { name: "Approve" }));
    await waitFor(() => expect(screen.queryByText(flaggedListing!.text)).toBeNull());
    expect(decide).toHaveBeenCalledWith({ itemId: flaggedListing!.id, decision: "approve", note: "Looks fine" });
    expect(screen.getByText("2 open items")).toBeTruthy();
    await act(async () => finish({ ok: true, item: flaggedListing }));
    expect(screen.getByRole("status").textContent).toContain("Approved");
    expect(screen.queryByText(flaggedListing!.text)).toBeNull();
  });

  it("F-WEB-10 R2 reject sends the decision reject and no note when the field is empty", async () => {
    const decide = vi.fn(async () => ({ ok: true as const, item: blockedMessage! }));
    render(shell(<ModerationQueue initial={firstPage} decide={decide as never} />));
    fireEvent.click(within(rowOf(blockedMessage!.text)).getByRole("button", { name: "Reject" }));
    await waitFor(() => expect(decide).toHaveBeenCalledWith({ itemId: blockedMessage!.id, decision: "reject" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("Rejected"));
  });

  it("T-WEB-024 a change that the service rejects puts the row back and shows an error", async () => {
    const error = "The change could not be applied. The item is still open.";
    const decide = vi.fn(async () => ({ ok: false as const, message: error }));
    render(shell(<ModerationQueue initial={firstPage} decide={decide as never} />));
    fireEvent.click(within(rowOf(flaggedListing!.text)).getByRole("button", { name: "Approve" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain(error));
    const row = within(rowOf(flaggedListing!.text));
    expect(row.getByText("Flag")).toBeTruthy();
    expect(row.getByRole("button", { name: "Approve" }).hasAttribute("disabled")).toBe(false);
    expect(row.getByRole("button", { name: "Reject" }).hasAttribute("disabled")).toBe(false);
    expect(screen.getByText("3 open items")).toBeTruthy();
  });

  it("T-ST-004 a rejected edit restores the old list in its old order and announces the error in the status region", async () => {
    const error = "The change could not be applied. The item is still open.";
    const decide = vi.fn(async () => ({ ok: false as const, message: error }));
    render(shell(<ModerationQueue initial={firstPage} decide={decide as never} />));
    fireEvent.click(within(rowOf(blockedMessage!.text)).getByRole("button", { name: "Reject" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(error));
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows.map((row) => row.textContent?.includes(flaggedListing!.text) || row.textContent?.includes(blockedMessage!.text) || row.textContent?.includes(lowReview!.text))).toEqual([true, true, true]);
    expect(rows[0]!.textContent).toContain(flaggedListing!.text);
    expect(rows[1]!.textContent).toContain(blockedMessage!.text);
    expect(rows[2]!.textContent).toContain(lowReview!.text);
  });

  it("F-WEB-10 R2 a note of more than 500 characters is not sent and the error is linked to the field", () => {
    const decide = vi.fn();
    render(shell(<ModerationQueue initial={firstPage} decide={decide as never} />));
    const row = within(rowOf(flaggedListing!.text));
    fireEvent.change(row.getByLabelText(/^Note/), { target: { value: "n".repeat(501) } });
    fireEvent.click(row.getByRole("button", { name: "Approve" }));
    expect(decide).not.toHaveBeenCalled();
    expect(row.getByLabelText(/^Note/).getAttribute("aria-invalid")).toBe("true");
    expect(row.getAllByText(/at most 500 characters/).length).toBeGreaterThan(0);
    expect(screen.getByText(flaggedListing!.text)).toBeTruthy();
  });

  it("F-WEB-10 R2 while a decision is on its way the two buttons of the row cannot be used again", async () => {
    const decide = vi.fn(() => new Promise<never>(() => {}));
    render(shell(<ModerationQueue initial={firstPage} decide={decide as never} />));
    fireEvent.click(within(rowOf(lowReview!.text)).getByRole("button", { name: "Approve" }));
    await waitFor(() => expect(decide).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(lowReview!.text)).toBeNull();
  });
});

describe("who may open the page (F-WEB-10 R3, NF-ZT-11)", () => {
  it("F-WEB-10 R3 a buyer and a seller see the forbidden page and moderation is not asked", async () => {
    for (const state of [buyer, seller]) {
      const client = new FakeMarketplaceClient();
      const { unmount } = render(shell(await ModerationQueueView({ client, state, cookie: fakeSessionCookie("u-buyer-1"), page: 1 })));
      expect(screen.getByText("You do not have access to this page.")).toBeTruthy();
      expect(screen.getByRole("link", { name: "Home" }).getAttribute("href")).toBe("/");
      expect(screen.queryByText(flaggedListing!.text)).toBeNull();
      expect(client.calls).toEqual([]);
      unmount();
    }
  });

  it("NF-ZT-11 a page that thinks the user is a moderator still shows the forbidden page when the service says E_FORBIDDEN", async () => {
    const client = new FakeMarketplaceClient();
    render(shell(await ModerationQueueView({ client, state: moderator, cookie: fakeSessionCookie("u-buyer-1"), page: 1 })));
    expect(screen.getByText("You do not have access to this page.")).toBeTruthy();
    expect(screen.queryByText(flaggedListing!.text)).toBeNull();
  });

  it("F-WEB-10 R3 a visitor who is not signed in is asked to sign in", async () => {
    const client = new FakeMarketplaceClient();
    render(shell(await ModerationQueueView({ client, state: { state: "signed-out" }, cookie: undefined, page: 1 })));
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/sign-in");
    expect(client.calls).toEqual([]);
  });
});

describe("audit log view (F-MOD-04 R3 on the web)", () => {
  it("F-WEB-10 R1 the audit log lists the entries newest first with the moderator, the decision in words and the note", async () => {
    const client = new FakeMarketplaceClient();
    await client.decideQueueItem(moderatorCookie, flaggedListing!.id, { decision: "approve", note: "Looks fine" });
    await client.decideQueueItem(moderatorCookie, blockedMessage!.id, { decision: "reject" });
    render(shell(await AuditLogView({ client, state: moderator, cookie: moderatorCookie, page: 1 })));
    expect(screen.getByRole("heading", { level: 1, name: "Audit log" })).toBeTruthy();
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2);
    expect(rows[0]!.textContent).toContain("Rejected");
    expect(rows[1]!.textContent).toContain("Approved");
    expect(rows[1]!.textContent).toContain("Looks fine");
    expect(rows[0]!.textContent).toContain("Moderator One");
    expect(screen.getByRole("link", { name: "Moderation queue" }).getAttribute("href")).toBe("/moderation");
  });

  it("F-WEB-10 R3 a buyer sees the forbidden page instead of the audit log", async () => {
    const client = new FakeMarketplaceClient();
    render(shell(await AuditLogView({ client, state: buyer, cookie: fakeSessionCookie("u-buyer-1"), page: 1 })));
    expect(screen.getByText("You do not have access to this page.")).toBeTruthy();
    expect(client.calls).toEqual([]);
  });
});
