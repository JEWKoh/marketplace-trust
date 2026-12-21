import type { AccountState } from "../../../server/session";
import type { CatalogClient, CommunityClient } from "../../../shared/lib/marketplace-client";
import { dayOf } from "../../../shared/lib/order-words";
import { Breadcrumbs } from "../../../shared/ui/Breadcrumbs";
import { Pagination } from "../../../shared/ui/Pagination";
import { problemView } from "../../../shared/ui/ResultProblem";
import { MessageForm } from "./MessageForm";
import { MessageStatus } from "./MessageStatus";
import { signInPrompt } from "./sign-in-prompt";

type Props = { client: CommunityClient & CatalogClient; state: AccountState; cookie: string | undefined; listingId: string; buyerId: string; page: number };

/**
 * One thread (F-WEB-12): its messages as plain text, each with who wrote it and its status in words, and a reply form.
 * A thread that the user does not see is the not-found page, so its existence is not revealed.
 */
export async function ThreadView({ client, state, cookie, listingId, buyerId, page }: Props) {
  if (state.state !== "signed-in" || cookie === undefined) return signInPrompt(state, "Inbox");
  const base = `/inbox/${listingId}/${buyerId}`;
  const retry = page > 1 ? `${base}?page=${page}` : base;
  const [messages, listing] = await Promise.all([client.getThread(cookie, listingId, buyerId, page), client.getListing(listingId, cookie)]);
  if (messages.kind !== "ok") return problemView(messages, retry);
  const title = listing.kind === "ok" ? listing.data.title : "a listing";
  const { items, total, pageSize } = messages.data;
  return (
    <>
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Inbox", href: "/inbox" }, { label: title }]} />
      <h1>{`Conversation about ${title}`}</h1>
      <ol className="message-list">
        {items.map((message) => (
          <li key={message.id} className="message">
            <p className="message-meta">
              <strong>{message.senderId === message.buyerId ? "Buyer" : "Seller"}</strong> <span>{dayOf(message.createdAt)}</span> <MessageStatus status={message.status} />
            </p>
            <p className="message-text">{message.body}</p>
          </li>
        ))}
      </ol>
      <Pagination page={page} pageSize={pageSize} total={total} hrefFor={(number) => (number === 1 ? base : `${base}?page=${number}`)} />
      <section aria-labelledby="reply-title">
        <h2 id="reply-title">Reply</h2>
        <MessageForm listingId={listingId} buyerId={buyerId} submitLabel="Reply" />
      </section>
    </>
  );
}
