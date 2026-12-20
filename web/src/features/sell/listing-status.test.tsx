import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeListings, fakeSessionCookie } from "../../shared/lib/fake-catalog-data";
import { FakeMarketplaceClient } from "../../shared/lib/fake-marketplace-client";
import { useCartStore } from "../../store/cart-store";
import { DashboardListingsView, OwnListingStatus } from "./index";

const seller = { state: "signed-in", account: { displayName: "Sana Seller", role: "seller" } } as const;
const base = fakeListings[0]!;

function withQueries(children: React.ReactNode) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>;
}

function stubFetch(answers: Array<{ status: string; holdReason?: string | null }>) {
  let call = 0;
  const spy = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => {
    const answer = answers[Math.min(call, answers.length - 1)]!;
    call += 1;
    return Response.json({ ...base, status: answer.status, holdReason: answer.holdReason ?? null });
  });
  vi.stubGlobal("fetch", spy);
  return spy;
}

beforeEach(() => {
  vi.useFakeTimers();
  useCartStore.setState({ cartLines: [], role: null });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("status words for held and blocked listings (F-WEB-11)", () => {
  it("T-WEB-026 a held listing on the dashboard shows Under review with a reason, and a blocked one shows Not published", async () => {
    const held = { ...base, status: "held" as const, holdReason: "spam_model" };
    const blocked = { ...fakeListings[1]!, sellerId: base.sellerId, sellerName: base.sellerName, status: "blocked" as const, holdReason: null };
    const client = new FakeMarketplaceClient({ listings: [held, blocked] });
    vi.useRealTimers();
    render(withQueries(await DashboardListingsView({ client, state: seller, cookie: fakeSessionCookie(base.sellerId), page: 1 })));
    expect(screen.getByText("Under review")).toBeTruthy();
    expect(screen.getByText(/looks like spam/i)).toBeTruthy();
    expect(screen.getByText("Not published")).toBeTruthy();
  });

  it("T-WEB-026 a held status is words first and does not poll", async () => {
    const spy = stubFetch([{ status: "held" }]);
    render(withQueries(<OwnListingStatus id={base.id} status="held" holdReason="toxicity_model" />));
    expect(screen.getByText("Under review")).toBeTruthy();
    expect(screen.getByText(/may be abusive/i)).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20000);
    });
    expect(spy).not.toHaveBeenCalled();
  });

  it("T-WEB-027 a pending item is read again every 5 seconds and polling stops when the status changes", async () => {
    const spy = stubFetch([{ status: "pending" }, { status: "published" }]);
    render(withQueries(<OwnListingStatus id={base.id} status="pending" holdReason={null} />));
    expect(screen.getByText("Pending")).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4900);
    });
    expect(spy).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(String(spy.mock.calls[0]?.[0])).toBe(`/api/listings/${base.id}`);
    expect(screen.getByText("Pending")).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(spy).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Published")).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30000);
    });
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("T-WEB-027 a pending item that goes under review shows the words and the reason", async () => {
    stubFetch([{ status: "held", holdReason: "trust_unavailable" }]);
    render(withQueries(<OwnListingStatus id={base.id} status="pending" holdReason={null} />));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5100);
    });
    expect(screen.getByText("Under review")).toBeTruthy();
    expect(screen.getByText(/checks are not available/i)).toBeTruthy();
  });
});

describe("no copies of server data (NF-ST-02)", () => {
  it("T-ST-002 a listing loaded by a query is not in the store", async () => {
    stubFetch([{ status: "published" }]);
    render(withQueries(<OwnListingStatus id={base.id} status="pending" holdReason={null} />));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5100);
    });
    expect(screen.getByText("Published")).toBeTruthy();
    const state = useCartStore.getState();
    const dataKeys = Object.entries(state)
      .filter(([, value]) => typeof value !== "function")
      .map(([key]) => key)
      .sort();
    expect(dataKeys).toEqual(["cartLines", "role"]);
    expect(JSON.stringify(state)).not.toContain(base.title);
    expect(JSON.stringify(state)).not.toContain("published");
  });
});
