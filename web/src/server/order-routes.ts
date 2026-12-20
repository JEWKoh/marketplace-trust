import { requestSchema as placeOrderRequest } from "../../../contracts/orders/order-create.schema";
import { clientIpOf, readBody } from "./account-routes";
import { maxCookieLength } from "./clients/service-call";
import { createStateChangingHandler, errorResponse, jsonResponse } from "./http";
import { getMarketplaceClient } from "./marketplace";
import { cartLimits } from "../shared/lib/limits";
import type { CartPrices } from "../shared/lib/cart-prices";
import type { CatalogClient, ClientResult, OrdersClient } from "../shared/lib/marketplace-client";
import { parseUuidParam } from "../shared/lib/route-params";

const unavailableMessage = "Orders are not available right now. Try again later.";
const pricesUnavailableMessage = "The prices are not available right now. Try again later.";

type Deps = { client?: OrdersClient & CatalogClient; webOrigin?: string };

function answer(result: ClientResult<unknown>, status = 200): Response {
  if (result.kind === "ok") return jsonResponse(result.data, { status });
  return result.kind === "error" ? errorResponse(result.error.code, result.error.message) : errorResponse("E_UPSTREAM", unavailableMessage);
}

/**
 * Route handlers for checkout and for the cart prices. Placing an order checks the Origin first (NF-SEC-06), checks the
 * body with the contract schema (so a price or a card field never leaves web) and calls orders from the server with
 * the cookie of the visitor. Orders still decides who may order what (NF-SEC-03). The prices of the cart are read
 * from catalog by id, and only the title, price and picture key go back to the browser.
 */
export function createOrderRoutes(deps: Deps = {}) {
  const client = (): OrdersClient & CatalogClient => (deps.client ??= getMarketplaceClient());

  const place = createStateChangingHandler(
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
      const parsed = placeOrderRequest.safeParse(json);
      if (!parsed.success) return errorResponse("E_VALIDATION", "The request is not valid.");
      return answer(await client().placeOrder(cookie, parsed.data, clientIpOf(request)), 201);
    },
    { webOrigin: deps.webOrigin },
  );

  async function cartPrices(request: Request): Promise<Response> {
    const raw = new URL(request.url).searchParams.get("ids") ?? "";
    const ids = raw.split(",").map((id) => parseUuidParam(id));
    if (raw === "" || ids.length > cartLimits.lines || ids.some((id) => id === null) || new Set(ids).size !== ids.length) {
      return errorResponse("E_VALIDATION", "The request is not valid.");
    }
    const found = await Promise.all((ids as string[]).map((id) => client().getListing(id)));
    const items: CartPrices["items"] = [];
    for (const result of found) {
      if (result.kind === "ok") {
        const { id, title, priceCents, pictureKey } = result.data;
        items.push({ id, title, priceCents, pictureKey });
      } else if (result.kind === "unavailable" || result.error.code !== "E_NOT_FOUND") {
        return errorResponse("E_UPSTREAM", pricesUnavailableMessage);
      }
    }
    return jsonResponse({ items });
  }

  return { place, cartPrices };
}

/** The handlers used by the route files. */
export const orderRoutes = createOrderRoutes();
