import Link from "next/link";
import type { AccountState } from "../../../server/session";
import type { ModerationClient } from "../../../shared/lib/marketplace-client";
import { Breadcrumbs } from "../../../shared/ui/Breadcrumbs";
import { Pagination } from "../../../shared/ui/Pagination";
import { problemView } from "../../../shared/ui/ResultProblem";
import { ModerationQueue } from "./ModerationQueue";
import { forbiddenNotice, signInNotice } from "./notices";

type Props = { client: ModerationClient; state: AccountState; cookie: string | undefined; page: number };

const heading = "Moderation queue";

/**
 * The moderator queue page (F-WEB-10). A visitor who is not signed in is asked to sign in and a user who is not a moderator
 * sees the forbidden page. That is only a convenience: moderation answers E_FORBIDDEN to anyone else, and the page shows the
 * forbidden page for that answer too (NF-ZT-11).
 */
export async function ModerationQueueView({ client, state, cookie, page }: Props) {
  if (state.state !== "signed-in" || cookie === undefined) return signInNotice(state, heading);
  if (state.account.role !== "moderator") return forbiddenNotice(heading);
  const result = await client.getModerationQueue(cookie, page);
  if (result.kind === "error" && result.error.code === "E_FORBIDDEN") return forbiddenNotice(heading);
  if (result.kind === "error" && result.error.code === "E_UNAUTHENTICATED") return signInNotice({ state: "signed-out" }, heading);
  if (result.kind !== "ok") return problemView(result, page > 1 ? `/moderation?page=${page}` : "/moderation");
  const { total, pageSize } = result.data;
  return (
    <>
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Moderation" }]} />
      <h1>{heading}</h1>
      <p>
        <Link href="/moderation/audit">Audit log</Link>
      </p>
      <ModerationQueue initial={result.data} page={page} />
      <Pagination page={page} pageSize={pageSize} total={total} hrefFor={(number) => (number === 1 ? "/moderation" : `/moderation?page=${number}`)} />
    </>
  );
}
