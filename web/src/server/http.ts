import { errorCodes, type ErrorCode } from "../../../contracts/errors";
import { getWebOrigin } from "./config/web";

const jsonHeaders = {
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "no-store",
} as const;

/** A JSON answer with nosniff and no-store (NF-SEC-08). X-Powered-By is switched off in next.config.mjs. */
export function jsonResponse(body: unknown, init: { status?: number } = {}): Response {
  return new Response(JSON.stringify(body), { status: init.status ?? 200, headers: jsonHeaders });
}

/** Error body of SPEC.md section 5. The message is fixed text, never a copy of the request. */
export function errorResponse(code: ErrorCode, message: string): Response {
  return jsonResponse({ error: { code, message, requestId: crypto.randomUUID() } }, { status: errorCodes[code] });
}

const STATE_CHANGING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** Refuses a state-changing request whose Origin is missing or is not the web origin (NF-SEC-06). */
export function checkOrigin(request: Request, webOrigin: string): Response | null {
  if (!STATE_CHANGING.has(request.method.toUpperCase())) return null;
  if (request.headers.get("origin") === webOrigin) return null;
  return errorResponse("E_ORIGIN", "The request did not come from this site.");
}

type Handler = (request: Request) => Response | Promise<Response>;

/** Wraps a route handler so that the Origin check runs first. The service called by the handler still checks the user (NF-SEC-03). */
export function createStateChangingHandler(handler: Handler, options: { webOrigin?: string } = {}): (request: Request) => Promise<Response> {
  return async (request) => {
    const refused = checkOrigin(request, options.webOrigin ?? getWebOrigin());
    return refused ?? handler(request);
  };
}
