import Link from "next/link";
import type { AccountState } from "../../../server/session";
import type { ModerationClient } from "../../../shared/lib/marketplace-client";
import { decisionWords, timeOf } from "../../../shared/lib/moderation-words";
import { Breadcrumbs } from "../../../shared/ui/Breadcrumbs";
import { Pagination } from "../../../shared/ui/Pagination";
import { problemView } from "../../../shared/ui/ResultProblem";
import { forbiddenNotice, signInNotice } from "./notices";

type Props = { client: ModerationClient; state: AccountState; cookie: string | undefined; page: number };

const heading = "Audit log";

/** The audit log page (F-MOD-04 R3): one row per decision, newest first. Notes are plain text. Moderation enforces the role (NF-ZT-11). */
export async function AuditLogView({ client, state, cookie, page }: Props) {
  if (state.state !== "signed-in" || cookie === undefined) return signInNotice(state, heading);
  if (state.account.role !== "moderator") return forbiddenNotice(heading);
  const result = await client.getModerationAudit(cookie, page);
  if (result.kind === "error" && result.error.code === "E_FORBIDDEN") return forbiddenNotice(heading);
  if (result.kind === "error" && result.error.code === "E_UNAUTHENTICATED") return signInNotice({ state: "signed-out" }, heading);
  if (result.kind !== "ok") return problemView(result, page > 1 ? `/moderation/audit?page=${page}` : "/moderation/audit");
  const { items, total, pageSize } = result.data;
  return (
    <>
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Moderation", href: "/moderation" }, { label: heading }]} />
      <h1>{heading}</h1>
      <p>
        <Link href="/moderation">Moderation queue</Link>
      </p>
      {items.length === 0 ? (
        <section aria-labelledby="no-decisions-title" className="notice">
          <h2 id="no-decisions-title">No decisions yet</h2>
          <p>Every decision of a moderator will appear here.</p>
        </section>
      ) : (
        <table className="listing-table">
          <caption>Decisions, newest first</caption>
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">Moderator</th>
              <th scope="col">Decision</th>
              <th scope="col">Note</th>
              <th scope="col">Result</th>
            </tr>
          </thead>
          <tbody>
            {items.map((entry) => (
              <tr key={entry.id}>
                <th scope="row" data-label="When">
                  {timeOf(entry.at)}
                </th>
                <td data-label="Moderator">{entry.actorName}</td>
                <td data-label="Decision">{decisionWords[entry.decision]}</td>
                <td data-label="Note" className="message-text">
                  {entry.note ?? "No note"}
                </td>
                <td data-label="Result">{entry.outcome === "published" ? "Published" : "Blocked"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Pagination page={page} pageSize={pageSize} total={total} hrefFor={(number) => (number === 1 ? "/moderation/audit" : `/moderation/audit?page=${number}`)} />
    </>
  );
}
