import type { ZodType } from "zod";
import { requestSchema as createRequest } from "../../../contracts/catalog/listing-create.schema";
import { requestSchema as updateRequest } from "../../../contracts/catalog/listing-update.schema";
import { clientIpOf, readBody } from "./account-routes";
import { maxCookieLength } from "./clients/service-call";
import { createStateChangingHandler, errorResponse, jsonResponse } from "./http";
import { getMarketplaceClient } from "./marketplace";
import { parseUuidParam } from "../shared/lib/route-params";
import type { CatalogClient, ClientResult } from "../shared/lib/marketplace-client";

const unavailableMessage = "Listings are not available right now. Try again later.";

type Deps = { client?: CatalogClient; webOrigin?: string };

function answer(result: ClientResult<unknown>, status = 200): Response {
  if (result.kind === "ok") return jsonResponse(result.data, { status });
  return result.kind === "error" ? errorResponse(result.error.code, result.error.message) : errorResponse("E_UPSTREAM", unavailableMessage);
}

/**
 * Route handlers for the sell form and the dashboard buttons. Each checks the Origin first (NF-SEC-06), checks the
 * body and the id with the contract schema, and calls catalog from the server with the cookie of the visitor.
 * Catalog still decides who may do what (NF-SEC-03). The browser never holds the service token.
 */
export function createListingRoutes(deps: Deps = {}) {
  const catalog = (): CatalogClient => (deps.client ??= getMarketplaceClient());
  const guard = (handler: (request: Request) => Promise<Response>) => createStateChangingHandler(handler, { webOrigin: deps.webOrigin });

  async function parseBody<T>(request: Request, schema: ZodType<T>): Promise<{ ok: true; value: T } | { ok: false; response: Response }> {
    const text = await readBody(request);
    if (text === null) return { ok: false, response: errorResponse("E_TOO_LARGE", "The request is too large.") };
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return { ok: false, response: errorResponse("E_VALIDATION", "The request is not valid.") };
    }
    const parsed = schema.safeParse(json);
    return parsed.success ? { ok: true, value: parsed.data } : { ok: false, response: errorResponse("E_VALIDATION", "The request is not valid.") };
  }

  function sessionCookie(request: Request): string | Response {
    const cookie = request.headers.get("cookie") ?? "";
    if (cookie === "") return errorResponse("E_UNAUTHENTICATED", "Sign in to continue.");
    if (cookie.length > maxCookieLength) return errorResponse("E_VALIDATION", "The request is not valid.");
    return cookie;
  }

  function idOf(raw: string): string | Response {
    return parseUuidParam(raw) ?? errorResponse("E_VALIDATION", "The request is not valid.");
  }

  return {
    /** Reads one listing for its owner. Catalog shows a held or blocked listing to its owner only. */
    get: async (request: Request, rawId: string): Promise<Response> => {
      const id = idOf(rawId);
      if (id instanceof Response) return id;
      const cookie = sessionCookie(request);
      if (cookie instanceof Response) return cookie;
      return answer(await catalog().getListing(id, cookie));
    },
    create: guard(async (request) => {
      const cookie = sessionCookie(request);
      if (cookie instanceof Response) return cookie;
      const body = await parseBody(request, createRequest);
      if (!body.ok) return body.response;
      return answer(await catalog().createListing(cookie, body.value, clientIpOf(request)), 201);
    }),
    update: (request: Request, rawId: string): Promise<Response> =>
      guard(async (checked) => {
        const id = idOf(rawId);
        if (id instanceof Response) return id;
        const cookie = sessionCookie(checked);
        if (cookie instanceof Response) return cookie;
        const body = await parseBody(checked, updateRequest);
        if (!body.ok) return body.response;
        return answer(await catalog().updateListing(cookie, id, body.value, clientIpOf(checked)));
      })(request),
    archive: (request: Request, rawId: string): Promise<Response> =>
      guard(async (checked) => {
        const id = idOf(rawId);
        if (id instanceof Response) return id;
        const cookie = sessionCookie(checked);
        if (cookie instanceof Response) return cookie;
        return answer(await catalog().archiveListing(cookie, id, clientIpOf(checked)));
      })(request),
  };
}

/** The handlers used by the route files. */
export const listingRoutes = createListingRoutes();
