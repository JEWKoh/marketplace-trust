import { clientIpOf, readBody } from "./account-routes";
import { maxCookieLength } from "./clients/service-call";
import { createStateChangingHandler, errorResponse, jsonResponse } from "./http";
import { getMarketplaceClient } from "./marketplace";
import { createReviewSchema } from "../shared/lib/community-fields";
import type { ClientResult, ReviewsClient } from "../shared/lib/marketplace-client";

const unavailableMessage = "Reviews are not available right now. Try again later.";

type Deps = { client?: ReviewsClient; webOrigin?: string };

function answer(result: ClientResult<unknown>, status: number): Response {
  if (result.kind === "ok") return jsonResponse(result.data, { status });
  return result.kind === "error" ? errorResponse(result.error.code, result.error.message) : errorResponse("E_UPSTREAM", unavailableMessage);
}

/**
 * Route handler of the review form. It checks the Origin first (NF-SEC-06), checks the body with a strict schema (so an
 * author or a status never leaves web) and calls community from the server with the cookie of the visitor. Community
 * still decides who may review (NF-SEC-03).
 */
export function createReviewRoutes(deps: Deps = {}) {
  const client = (): ReviewsClient => (deps.client ??= getMarketplaceClient());

  const send = createStateChangingHandler(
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
      const parsed = createReviewSchema.safeParse(json);
      if (!parsed.success) return errorResponse("E_VALIDATION", "The request is not valid.");
      return answer(await client().createReview(cookie, parsed.data, clientIpOf(request)), 201);
    },
    { webOrigin: deps.webOrigin },
  );

  return { send };
}

/** The handlers used by the route files. */
export const reviewRoutes = createReviewRoutes();
