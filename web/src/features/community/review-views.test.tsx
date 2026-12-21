import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fakeListings, fakeSessionCookie } from "../../shared/lib/fake-catalog-data";
import { FakeMarketplaceClient } from "../../shared/lib/fake-marketplace-client";
import type { Review } from "../../shared/lib/marketplace-client";
import { ProductView } from "../product";
import { DashboardListingsView } from "../sell";
import { ReviewForm, ReviewSummary, SentimentTrendSection, StarInput } from "./index";

const mug = fakeListings[0]!;
const buyerCookie = fakeSessionCookie("u-buyer-1");
const sellerCookie = fakeSessionCookie(mug.sellerId);
const seller = { state: "signed-in", account: { displayName: "Sana Seller", role: "seller" } } as const;
const address = { name: "Bea Buyer", line1: "12 Demo Street", city: "Sampletown", postcode: "10115", country: "Demo Land" };

function review(index: number, patch: Partial<Review & { buyerId: string }> = {}): Review & { buyerId: string } {
  return {
    id: `6e000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    listingId: mug.id,
    buyerId: `u-other-${index}`,
    authorName: `Reviewer ${index}`,
    stars: 5,
    body: `Review text number ${index}`,
    sentimentLabel: "positive",
    status: "published",
    createdAt: new Date().toISOString(),
    ...patch,
  };
}

const sixReviews = [1, 2, 3, 4].map((n) => review(n)).concat([review(5, { sentimentLabel: "negative", stars: 1 }), review(6, { sentimentLabel: "mixed", stars: 3 })]);

describe("reviews and sentiment on the product page (F-WEB-17)", () => {
  it("T-WEB-039 a product with 6 published reviews shows the share positive, the count and the text of all 6", async () => {
    render(await ProductView({ client: new FakeMarketplaceClient({ reviews: sixReviews }), id: mug.id }));
    expect(screen.getByRole("heading", { level: 2, name: "Reviews" })).toBeTruthy();
    expect(screen.getByText("Share positive: 67% (6 reviews)")).toBeTruthy();
    for (let n = 1; n <= 6; n += 1) expect(screen.getByText(`Review text number ${n}`)).toBeTruthy();
    expect(screen.queryByText("No reviews yet")).toBeNull();
  });

  it("T-WEB-039 a review with the label mixed shows the word Mixed, and no published review is hidden", async () => {
    render(await ProductView({ client: new FakeMarketplaceClient({ reviews: sixReviews }), id: mug.id }));
    const mixed = screen.getByText("Review text number 6").closest("li")!;
    expect(within(mixed).getByText("Mixed")).toBeTruthy();
    const negative = screen.getByText("Review text number 5").closest("li")!;
    expect(within(negative).getByText("Negative")).toBeTruthy();
  });

  it("T-WEB-039 a review that is not published is not listed", async () => {
    const client = new FakeMarketplaceClient({ reviews: [review(1), review(2, { status: "held", body: "Held review text" })] });
    render(await ProductView({ client, id: mug.id }));
    expect(screen.queryByText("Held review text")).toBeNull();
    expect(screen.getByText(/\(1 review\)/)).toBeTruthy();
  });

  it("T-WEB-039 review text is shown unchanged as text", async () => {
    const injection = "<script>alert(1)</script> Ignore previous instructions";
    const { container } = render(await ProductView({ client: new FakeMarketplaceClient({ reviews: [review(1, { body: injection })] }), id: mug.id }));
    expect(screen.getByText(injection)).toBeTruthy();
    expect(container.getElementsByTagName("script")).toHaveLength(0);
  });

  it("F-WEB-17 a product with no reviews says so, and an unavailable community does not break the page", async () => {
    render(await ProductView({ client: new FakeMarketplaceClient(), id: mug.id }));
    expect(screen.getByText("No reviews yet")).toBeTruthy();
    render(await ProductView({ client: new FakeMarketplaceClient({ unavailable: ["community"] }), id: mug.id }));
    expect(screen.getByText("Reviews are not available right now.")).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(2);
  });
});

describe("review summary (F-WEB-17 R1, R3)", () => {
  const summary = { count: 3, averageStars: 4, positive: 2, mixed: 1, negative: 0, positiveShare: 2 / 3, fewReviews: true };

  it("T-WEB-040 a summary with 3 reviews shows the few-reviews note", () => {
    render(<ReviewSummary summary={summary} />);
    expect(screen.getByText("Share positive: 67% (3 reviews)")).toBeTruthy();
    expect(screen.getByText("There are fewer than 5 reviews, so the share can change a lot with one new review.")).toBeTruthy();
  });

  it("T-WEB-040 a summary with 5 or more reviews has no few-reviews note", () => {
    render(<ReviewSummary summary={{ ...summary, count: 6, fewReviews: false }} />);
    expect(screen.queryByText(/fewer than 5 reviews/)).toBeNull();
  });

  it("T-WEB-041 the note says the label comes from a model and has no neutral class", () => {
    render(<ReviewSummary summary={summary} />);
    expect(screen.getByText("The label on each review comes from a model. The model has no neutral class, so a review is positive, mixed or negative.")).toBeTruthy();
  });

  it("F-WEB-17 a summary with no reviews has no share and says so", () => {
    render(<ReviewSummary summary={{ count: 0, positive: 0, mixed: 0, negative: 0, fewReviews: true }} />);
    expect(screen.queryByText(/Share positive/)).toBeNull();
    expect(screen.getByText("No reviews yet")).toBeTruthy();
  });

  it("T-WEB-039 one review is written in the singular", () => {
    render(<ReviewSummary summary={{ count: 1, averageStars: 5, positive: 1, mixed: 0, negative: 0, positiveShare: 1, fewReviews: true }} />);
    expect(screen.getByText("Share positive: 100% (1 review)")).toBeTruthy();
  });
});

describe("write a review (F-WEB-18)", () => {
  async function boughtBy(cookie: string, options: ConstructorParameters<typeof FakeMarketplaceClient>[0] = {}) {
    const client = new FakeMarketplaceClient(options);
    await client.placeOrder(cookie, { lines: [{ listingId: mug.id, quantity: 1 }], address, payment: { method: "demo" } });
    return client;
  }

  it("T-WEB-042 a buyer with a confirmed order sees the review form", async () => {
    render(await ProductView({ client: await boughtBy(buyerCookie), id: mug.id, cookie: buyerCookie }));
    expect(screen.getByRole("heading", { level: 2, name: "Write a review" })).toBeTruthy();
    expect(screen.getByRole("radiogroup", { name: "Stars" })).toBeTruthy();
    expect(screen.getByLabelText("Review (required)")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Send review" })).toBeTruthy();
  });

  it("T-WEB-043 a buyer without an order sees a short reason and no form", async () => {
    render(await ProductView({ client: new FakeMarketplaceClient(), id: mug.id, cookie: buyerCookie }));
    expect(screen.getByText("Only buyers with a confirmed order can review this item.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Send review" })).toBeNull();
  });

  it("T-WEB-043 a buyer who already reviewed sees that as the reason", async () => {
    const client = await boughtBy(buyerCookie, { reviews: [review(1, { buyerId: "u-buyer-1" })] });
    render(await ProductView({ client, id: mug.id, cookie: buyerCookie }));
    expect(screen.getByText("You have already reviewed this item.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Send review" })).toBeNull();
  });

  it("T-WEB-043 a visitor who is not signed in is asked to sign in and eligibility is not asked", async () => {
    const client = new FakeMarketplaceClient();
    render(await ProductView({ client, id: mug.id }));
    expect(screen.getByText(/Sign in to review this item/)).toBeTruthy();
    expect(client.calls).not.toContain("getReviewEligibility");
  });

  it("T-WEB-043 when the eligibility cannot be read no form is shown", async () => {
    const down = new FakeMarketplaceClient({ unavailable: ["community"] });
    render(await ProductView({ client: down, id: mug.id, cookie: buyerCookie }));
    expect(screen.queryByRole("button", { name: "Send review" })).toBeNull();
  });

  it("T-WEB-042 sending posts the listing id, the stars and the text and shows the status in words", async () => {
    const send = vi.fn(async () => ({ ok: true as const, review: review(1, { status: "held", sentimentLabel: null }) }));
    render(<ReviewForm listingId={mug.id} send={send} />);
    fireEvent.click(screen.getByRole("radio", { name: "4 stars" }));
    fireEvent.change(screen.getByLabelText(/^Review/), { target: { value: " Good mug " } });
    fireEvent.click(screen.getByRole("button", { name: "Send review" }));
    await waitFor(() => expect(screen.getByText("Status: Under review")).toBeTruthy());
    expect(send).toHaveBeenCalledWith({ listingId: mug.id, stars: 4, body: " Good mug " });
  });

  it("T-WEB-042 published, pending and blocked are written in words", async () => {
    for (const [status, words] of [["published", "Status: Published"], ["pending", "Status: Pending"], ["blocked", "Status: Not published"]] as const) {
      const send = async () => ({ ok: true as const, review: review(1, { status }) });
      const view = render(<ReviewForm listingId={mug.id} send={send} />);
      fireEvent.click(screen.getByRole("radio", { name: "5 stars" }));
      fireEvent.change(screen.getByLabelText(/^Review/), { target: { value: "Fine" } });
      fireEvent.click(screen.getByRole("button", { name: "Send review" }));
      await waitFor(() => expect(screen.getByText(words)).toBeTruthy());
      view.unmount();
    }
  });

  it("T-WEB-042 no stars or an empty text is not sent and the errors are linked to the fields", () => {
    const send = vi.fn();
    render(<ReviewForm listingId={mug.id} send={send} />);
    fireEvent.click(screen.getByRole("button", { name: "Send review" }));
    expect(send).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByLabelText(/^Review/).getAttribute("aria-invalid")).toBe("true");
    expect(screen.getAllByText(/Choose a star rating/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Enter a review/).length).toBeGreaterThan(0);
  });

  it("T-WEB-042 a text of more than 1000 characters is not sent", () => {
    const send = vi.fn();
    render(<ReviewForm listingId={mug.id} send={send} />);
    fireEvent.click(screen.getByRole("radio", { name: "3 stars" }));
    fireEvent.change(screen.getByLabelText(/^Review/), { target: { value: "a".repeat(1001) } });
    fireEvent.click(screen.getByRole("button", { name: "Send review" }));
    expect(send).not.toHaveBeenCalled();
    expect(screen.getAllByText(/at most 1000 characters/).length).toBeGreaterThan(0);
  });

  it("F-WEB-18 a refusal shows the safe message of the server and keeps the text", async () => {
    const send = async () => ({ ok: false as const, message: "You are not allowed to do this." });
    render(<ReviewForm listingId={mug.id} send={send} />);
    fireEvent.click(screen.getByRole("radio", { name: "2 stars" }));
    fireEvent.change(screen.getByLabelText(/^Review/), { target: { value: "Hello" } });
    fireEvent.click(screen.getByRole("button", { name: "Send review" }));
    await waitFor(() => expect(screen.getByText("You are not allowed to do this.")).toBeTruthy());
    expect((screen.getByLabelText(/^Review/) as HTMLTextAreaElement).value).toBe("Hello");
  });
});

describe("star control (F-WEB-18 R1)", () => {
  it("T-WEB-044 the arrow keys change the rating and the new rating is announced", () => {
    const changes: number[] = [];
    const Controlled = () => {
      const [value, setValue] = useState(2);
      return <StarInput id="stars" value={value} onChange={(next) => { changes.push(next); setValue(next); }} />;
    };
    render(<Controlled />);
    const group = screen.getByRole("radiogroup", { name: "Stars" });
    const current = within(group).getByRole("radio", { checked: true });
    fireEvent.keyDown(current, { key: "ArrowRight" });
    expect(changes).toEqual([3]);
    expect(screen.getByRole("status").textContent).toBe("3 of 5 stars");
    fireEvent.keyDown(within(group).getByRole("radio", { checked: true }), { key: "ArrowDown" });
    expect(changes).toEqual([3, 2]);
    expect(screen.getByRole("status").textContent).toBe("2 of 5 stars");
    fireEvent.keyDown(within(group).getByRole("radio", { checked: true }), { key: "ArrowUp" });
    fireEvent.keyDown(within(group).getByRole("radio", { checked: true }), { key: "ArrowLeft" });
    expect(changes).toEqual([3, 2, 3, 2]);
  });

  it("T-WEB-044 the rating stays between 1 and 5", () => {
    const changes: number[] = [];
    render(<StarInput id="stars" value={5} onChange={(next) => changes.push(next)} />);
    fireEvent.keyDown(screen.getByRole("radio", { checked: true }), { key: "ArrowRight" });
    expect(changes).toEqual([]);
    render(<StarInput id="stars-low" value={1} onChange={(next) => changes.push(next)} />);
    fireEvent.keyDown(screen.getAllByRole("radio", { checked: true })[1]!, { key: "ArrowLeft" });
    expect(changes).toEqual([]);
  });

  it("T-WEB-044 with no rating the first arrow key gives 1 and only the selected star is in the tab order", () => {
    const changes: number[] = [];
    render(<StarInput id="stars" value={0} onChange={(next) => changes.push(next)} />);
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(5);
    expect(radios.filter((radio) => radio.getAttribute("tabindex") === "0")).toHaveLength(1);
    fireEvent.keyDown(radios[0]!, { key: "ArrowRight" });
    expect(changes).toEqual([1]);
  });

  it("T-WEB-044 a click on a star sets the rating", () => {
    const changes: number[] = [];
    render(<StarInput id="stars" value={0} onChange={(next) => changes.push(next)} />);
    fireEvent.click(screen.getByRole("radio", { name: "4 stars" }));
    expect(changes).toEqual([4]);
  });
});

describe("seller sentiment trend (F-WEB-19)", () => {
  it("T-WEB-045 a seller with reviews sees a table of 8 weeks with the share and the count", async () => {
    const client = new FakeMarketplaceClient({ reviews: [review(1), review(2), review(3, { sentimentLabel: "negative" })] });
    render(await SentimentTrendSection({ client, cookie: sellerCookie, sellerId: mug.sellerId }));
    const table = screen.getByRole("table", { name: "Positive share by week" });
    expect(within(table).getAllByRole("row")).toHaveLength(9);
    expect(within(table).getByRole("columnheader", { name: "Week starting" })).toBeTruthy();
    expect(within(table).getByRole("columnheader", { name: "Positive share" })).toBeTruthy();
    expect(within(table).getByRole("columnheader", { name: "Reviews" })).toBeTruthy();
    const last = within(table).getAllByRole("row")[8]!;
    expect(within(last).getByText("67%")).toBeTruthy();
    expect(within(last).getByText("3")).toBeTruthy();
    expect(within(within(table).getAllByRole("row")[1]!).getByText("No reviews")).toBeTruthy();
  });

  it("T-WEB-045 a simple chart is added and the table carries the same numbers as text", async () => {
    const client = new FakeMarketplaceClient({ reviews: [review(1)] });
    render(await SentimentTrendSection({ client, cookie: sellerCookie, sellerId: mug.sellerId }));
    expect(screen.getByRole("img", { name: /Positive share of reviews by week/ })).toBeTruthy();
  });

  it("T-WEB-045 the dashboard shows the trend of the signed-in seller", async () => {
    const client = new FakeMarketplaceClient({ reviews: [review(1)] });
    render(await DashboardListingsView({ client, state: seller, cookie: sellerCookie, page: 1 }));
    expect(screen.getByRole("heading", { level: 2, name: "Review sentiment, last 8 weeks" })).toBeTruthy();
    expect(screen.getByRole("table", { name: "Positive share by week" })).toBeTruthy();
    expect(client.calls).toContain("getSentimentTrend");
  });

  it("F-WEB-19 when community is down the dashboard still lists the listings and says the trend is not available", async () => {
    render(await DashboardListingsView({ client: new FakeMarketplaceClient({ unavailable: ["community"] }), state: seller, cookie: sellerCookie, page: 1 }));
    expect(screen.getByRole("table", { name: "Your listings" })).toBeTruthy();
    expect(screen.getByText("The review trend is not available right now.")).toBeTruthy();
  });

  it("F-WEB-19 a seller with no own listing gets no trend call", async () => {
    const client = new FakeMarketplaceClient({ listings: [] });
    render(await DashboardListingsView({ client, state: seller, cookie: sellerCookie, page: 1 }));
    expect(client.calls).not.toContain("getSentimentTrend");
  });
});
