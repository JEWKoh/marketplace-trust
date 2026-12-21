import { clientIpOf, readBody } from "./account-routes";
import { maxCookieLength } from "./clients/service-call";
import { createStateChangingHandler, errorResponse, jsonResponse } from "./http";
import { getMarketplaceClient } from "./marketplace";
import { decisionBodySchema } from "../shared/lib/moderation-fields";
import type { ClientResult, ModerationClient } from "../shared/lib/marketplace-client";

const unavailableMessage = "The change could not be applied. The item is still open.";

type Deps = { client?: ModerationClient; webOrigin?: string };

function answer(result: ClientResult<unknown>): Response {
  if (result.kind === "ok") return jsonResponse(result.data);
  return result.kind === "error" ? errorResponse(result.error.code, result.error.message) : errorResponse("E_UPSTREAM", unavailableMessage);
}

/**
 * Route handler of the moderator decision (F-WEB-10). It checks the Origin first (NF-SEC-06), checks the body with a strict
 * schema (so an actor never leaves web, NF-ZT-04) and calls moderation from the server with the cookie of the visitor.
 * Moderation decides who is a moderator (NF-ZT-11): a button that is shown or hidden changes nothing here.
 */
export function createModerationRoutes(deps: Deps = {}) {
  const client = (): ModerationClient => (deps.client ??= getMarketplaceClient());

  const decide = createStateChangingHandler(
    async (request) => {
      const cookie = request.headers.get("cookie") ?? "";
      if (cookie === "") return errorResponse("E_UNAUTHENTICATED", "Please sign in.");
      if (cookie.length > maxCookieLength) return errorResponse("E_VALIDATION", "The request is not valid.");
      const text = await readBody(request);
      if (text === null) return errorResponse("E_TOO_LARGE", "The request is too large.");
      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        return errorResponse("E_VALIDATION", "The request is not valid.");
      }
      const parsed = decisionBodySchema.safeParse(json);
      if (!parsed.success) return errorResponse("E_VALIDATION", "The request is not valid.");
      const { itemId, decision, note } = parsed.data;
      return answer(await client().decideQueueItem(cookie, itemId, { decision, ...(note === undefined ? {} : { note }) }, clientIpOf(request)));
    },
    { webOrigin: deps.webOrigin },
  );

  return { decide };
}

/** The handlers used by the route files. */
export const moderationRoutes = createModerationRoutes();
