import Link from "next/link";
import type { AccountState } from "../../../server/session";
import type { CatalogClient, CommunityClient } from "../../../shared/lib/marketplace-client";
import { dayOf } from "../../../shared/lib/order-words";
import { Breadcrumbs } from "../../../shared/ui/Breadcrumbs";
import { Pagination } from "../../../shared/ui/Pagination";
import { problemView } from "../../../shared/ui/ResultProblem";
import { MessageStatus } from "./MessageStatus";
import { signInPrompt } from "./sign-in-prompt";

type Props = { client: CommunityClient & CatalogClient; state: AccountState; cookie: string | undefined; page: number };

/**
 * The inbox page (F-WEB-12): the threads of the user, newest first, with the last message as plain text and its status in words.
 * React escapes the text, so nothing in a message becomes markup or runs (NF-SEC-04).
 */
export async function InboxView({ client, state, cookie, page }: Props) {
  if (state.state !== "signed-in" || cookie === undefined) return signInPrompt(state, "Inbox");
  const retry = page > 1 ? `/inbox?page=${page}` : "/inbox";
  const result = await client.getInbox(cookie, page);
  if (result.kind !== "ok") return problemView(result, retry);
  const { items, total, pageSize } = result.data;
  const titles = await Promise.all(items.map((thread) => client.getListing(thread.listingId, cookie)));
  return (
    <>
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Inbox" }]} />
      <h1>Inbox</h1>
      {items.length === 0 ? (
        <section aria-labelledby="no-messages-title" className="notice">
          <h2 id="no-messages-title">No messages yet</h2>
          <p>Messages to and from sellers and buyers will appear here.</p>
          <Link href="/" className="button button-primary">
            Start shopping
          </Link>
        </section>
      ) : (
        <table className="listing-table">
          <caption>Your conversations</caption>
          <thead>
            <tr>
              <th scope="col">Listing</th>
              <th scope="col">Last message</th>
              <th scope="col">Date</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {items.map((thread, index) => {
              const found = titles[index];
              const title = found?.kind === "ok" ? found.data.title : "A listing";
              return (
                <tr key={`${thread.listingId}/${thread.buyerId}`}>
                  <th scope="row" data-label="Listing">
                    <Link href={`/inbox/${thread.listingId}/${thread.buyerId}`}>{title}</Link>
                  </th>
                  <td data-label="Last message" className="message-text">
                    {thread.lastMessage.body}
                  </td>
                  <td data-label="Date">{dayOf(thread.lastMessage.createdAt)}</td>
                  <td data-label="Status">
                    <MessageStatus status={thread.lastMessage.status} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <Pagination page={page} pageSize={pageSize} total={total} hrefFor={(number) => (number === 1 ? "/inbox" : `/inbox?page=${number}`)} />
    </>
  );
}
