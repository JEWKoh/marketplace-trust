import { randomUUID } from "node:crypto";
import express, { type Express, type NextFunction, type Request, type Response } from "express";
import { z, type ZodType } from "zod";
import type { Caller } from "../config/env.js";
import { AppError, errorStatus, safeMessages, type ErrorCode } from "../domain/errors.js";
import { formatLogLine } from "../domain/log.js";
import type { Role, SessionUser } from "../domain/ports.js";
import { RateLimiter, type LimitResult } from "../domain/rate-limiter.js";
import { createReviewRequest, idParam, pageQuery, sellerParam, sendMessageRequest, statusRequest, threadParams } from "../domain/schemas.js";
import type { CommunityService } from "../services/community-service.js";
import { clientIpOf } from "./client-ip.js";
import { authenticate } from "./service-auth.js";

const bodyLimitBytes = 16384;
/** Endpoints without a query take none. An unknown parameter is E_VALIDATION (NF-SEC-01). */
const emptyQuery = z.strictObject({});
const cookieCap = 4096;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface AppDeps {
  config: { tokens: Record<Caller, string> };
  service: CommunityService;
  checkDatabase: () => Promise<void>;
  log: (line: string) => void;
  now: () => number;
  limits?: { addressMax?: number; clientIpMax?: number; messageMax?: number; messageIpMax?: number };
}

interface RequestContext {
  requestId: string;
  startedAt: number;
  route: string;
  caller?: Caller;
  code?: ErrorCode;
}

interface RouteContext {
  req: Request;
  res: Response;
  /** Set on the routes that need a session. */
  session: SessionUser | undefined;
}

interface RouteSpec {
  method: "get" | "post" | "patch";
  path: string;
  /** Which services may call it (SPEC.md section 6.4). */
  callers: readonly Caller[];
  /** User endpoints are limited per client IP. */
  userEndpoint: boolean;
  /** The session cookie is read from X-User-Cookie and must resolve. */
  session: boolean;
  /** The roles of the session user that may call it. */
  roles?: readonly Role[];
  handle: (context: RouteContext) => Promise<void>;
}

function contextOf(res: Response): RequestContext {
  return res.locals["context"] as RequestContext;
}

function rateLimited(result: LimitResult): AppError {
  return new AppError("E_RATE_LIMIT", result.retryAfterSeconds);
}

function readJson(req: Request): unknown {
  const raw: unknown = req.body;
  if (!Buffer.isBuffer(raw) || raw.length === 0) return undefined;
  try {
    return JSON.parse(raw.toString("utf8"));
  } catch {
    throw new AppError("E_VALIDATION");
  }
}

function validate<T>(schema: ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new AppError("E_VALIDATION");
  return parsed.data;
}

function queryOf(req: Request): Record<string, unknown> {
  return { ...req.query };
}

/** Builds the HTTP app. The checks run in the order of SPEC.md section 5.4. */
export function createApp(deps: AppDeps): Express {
  const { config, service } = deps;
  const addressLimiter = new RateLimiter(deps.now, deps.limits?.addressMax ?? 600, 60);
  const clientIpLimiter = new RateLimiter(deps.now, deps.limits?.clientIpMax ?? 120, 60);
  const messageLimiter = new RateLimiter(deps.now, deps.limits?.messageMax ?? 10, 60);
  const messageIpLimiter = new RateLimiter(deps.now, deps.limits?.messageIpMax ?? 20, 60);
  const app = express();
  app.disable("x-powered-by");
  app.disable("etag");

  // Request id, fixed headers and one log line per request.
  app.use((req, res, next) => {
    const sent = req.get("x-request-id");
    const requestId = sent !== undefined && uuidPattern.test(sent) ? sent : randomUUID();
    const context: RequestContext = { requestId, startedAt: deps.now(), route: "unmatched" };
    res.locals["context"] = context;
    res.set({ "X-Request-Id": requestId, "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" });
    res.on("finish", () => {
      const level = res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info";
      deps.log(
        formatLogLine({
          time: new Date(deps.now()).toISOString(),
          level,
          requestId,
          method: req.method,
          route: context.route,
          status: res.statusCode,
          durationMs: deps.now() - context.startedAt,
          ...(context.caller ? { caller: context.caller } : {}),
          ...(context.code ? { code: context.code } : {}),
        }),
      );
    });
    next();
  });

  // 1. Address rate limit, before the body is read.
  app.use((req, _res, next) => {
    const result = addressLimiter.hit(req.socket.remoteAddress ?? "unknown");
    next(result.allowed ? undefined : rateLimited(result));
  });

  // 2. Body size. The body stays raw bytes here and is parsed at the validation step.
  app.use(express.raw({ type: () => true, limit: bodyLimitBytes }));

  app.get("/health", async (_req, res) => {
    contextOf(res).route = "/health";
    try {
      await deps.checkDatabase();
    } catch {
      throw new AppError("E_UPSTREAM");
    }
    res.status(200).json({ status: "ok" });
  });

  const routes: RouteSpec[] = [
    {
      method: "post",
      path: "/v1/messages",
      callers: ["web"],
      userEndpoint: true,
      session: true,
      handle: async ({ req, res, session }) => {
        const input = validate(sendMessageRequest, readJson(req));
        const user = required(session);
        // Limits on messages only, counted per user and per client IP, once the request is valid.
        const byUser = messageLimiter.hit(user.userId);
        if (!byUser.allowed) throw rateLimited(byUser);
        const byIp = messageIpLimiter.hit(clientIpOf("web", req.get("x-client-ip"), req.socket.remoteAddress));
        if (!byIp.allowed) throw rateLimited(byIp);
        res.status(201).json(await service.send(user, { listingId: input.listingId, ...(input.buyerId === undefined ? {} : { buyerId: input.buyerId }), body: input.body }));
      },
    },
    {
      method: "get",
      path: "/v1/inbox",
      callers: ["web"],
      userEndpoint: true,
      session: true,
      handle: async ({ req, res, session }) => {
        const query = validate(pageQuery, queryOf(req));
        res.status(200).json(await service.inbox(required(session), query.page ?? 1));
      },
    },
    {
      method: "get",
      path: "/v1/threads/:listingId/:buyerId/messages",
      callers: ["web"],
      userEndpoint: true,
      session: true,
      handle: async ({ req, res, session }) => {
        const params = validate(threadParams, { ...req.params });
        const query = validate(pageQuery, queryOf(req));
        res.status(200).json(await service.thread(required(session), params.listingId, params.buyerId, query.page ?? 1));
      },
    },
    {
      method: "post",
      path: "/v1/reviews",
      callers: ["web"],
      userEndpoint: true,
      session: true,
      handle: async ({ req, res, session }) => {
        const input = validate(createReviewRequest, readJson(req));
        res.status(201).json(await service.createReview(required(session), input));
      },
    },
    {
      method: "get",
      path: "/v1/listings/:id/review-eligibility",
      callers: ["web"],
      userEndpoint: true,
      session: true,
      handle: async ({ req, res, session }) => {
        const id = validate(idParam, req.params["id"]);
        validate(emptyQuery, queryOf(req));
        res.status(200).json(await service.eligibility(required(session), id));
      },
    },
    {
      method: "get",
      path: "/v1/listings/:id/reviews",
      callers: ["web"],
      userEndpoint: true,
      session: false,
      handle: async ({ req, res }) => {
        const id = validate(idParam, req.params["id"]);
        const query = validate(pageQuery, queryOf(req));
        res.status(200).json(await service.listReviews(id, query.page ?? 1));
      },
    },
    {
      method: "get",
      path: "/v1/listings/:id/review-summary",
      callers: ["web"],
      userEndpoint: true,
      session: false,
      handle: async ({ req, res }) => {
        const id = validate(idParam, req.params["id"]);
        validate(emptyQuery, queryOf(req));
        res.status(200).json(await service.summaryOfListing(id));
      },
    },
    {
      method: "get",
      path: "/v1/sellers/:id/review-summary",
      callers: ["web"],
      userEndpoint: true,
      session: false,
      handle: async ({ req, res }) => {
        const id = validate(sellerParam, req.params["id"]);
        validate(emptyQuery, queryOf(req));
        res.status(200).json(await service.summaryOfSeller(id));
      },
    },
    {
      method: "get",
      path: "/v1/sellers/:id/sentiment-trend",
      callers: ["web"],
      userEndpoint: true,
      session: true,
      handle: async ({ req, res, session }) => {
        const id = validate(sellerParam, req.params["id"]);
        validate(emptyQuery, queryOf(req));
        res.status(200).json(await service.trend(required(session), id));
      },
    },
    {
      method: "patch",
      path: "/internal/v1/messages/:id/status",
      callers: ["moderation"],
      userEndpoint: false,
      session: false,
      handle: async ({ req, res }) => {
        const id = validate(idParam, req.params["id"]);
        const change = validate(statusRequest, readJson(req));
        res.status(200).json(await service.setMessageStatus(id, change.status));
      },
    },
    {
      method: "patch",
      path: "/internal/v1/reviews/:id/status",
      callers: ["moderation"],
      userEndpoint: false,
      session: false,
      handle: async ({ req, res }) => {
        const id = validate(idParam, req.params["id"]);
        const change = validate(statusRequest, readJson(req));
        res.status(200).json(await service.setReviewStatus(id, change.status));
      },
    },
  ];

  for (const spec of routes) {
    app[spec.method](spec.path, async (req: Request, res: Response) => {
      const context = contextOf(res);
      context.route = spec.path;
      // 3. Bearer token.
      const caller = authenticate(req.get("authorization"), config.tokens);
      if (caller === null) throw new AppError("E_SERVICE_AUTH");
      context.caller = caller;
      // 4. Origin: web only checks it (SPEC.md section 5.4). Community never sees a browser.
      // 5. Client IP limit on user endpoints.
      if (spec.userEndpoint) {
        const limit = clientIpLimiter.hit(clientIpOf(caller, req.get("x-client-ip"), req.socket.remoteAddress));
        if (!limit.allowed) throw rateLimited(limit);
      }
      // 6. Session.
      const cookie = req.get("x-user-cookie");
      if (cookie !== undefined && cookie.length > cookieCap) throw new AppError("E_VALIDATION");
      const session = spec.session ? await service.resolveSession(cookie ?? "") : undefined;
      // 7. Token permission and role for the endpoint.
      if (!spec.callers.includes(caller)) throw new AppError("E_FORBIDDEN");
      if (session !== undefined && spec.roles !== undefined && !spec.roles.includes(session.role)) throw new AppError("E_FORBIDDEN");
      // 8 to 11. Validation, lookup and rules run in the handler.
      await spec.handle({ req, res, session });
    });
  }

  app.use((_req, _res, next) => next(new AppError("E_NOT_FOUND")));

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const code = toErrorCode(error);
    const context = contextOf(res);
    context.code = code;
    if (error instanceof AppError && error.retryAfterSeconds !== undefined) res.set("Retry-After", String(error.retryAfterSeconds));
    res.status(errorStatus[code]).json({ error: { code, message: safeMessages[code], requestId: context.requestId } });
  });

  return app;
}

function required(session: SessionUser | undefined): SessionUser {
  if (session === undefined) throw new AppError("E_UNAUTHENTICATED");
  return session;
}

/** Body parser errors are known by their type. Anything else is an internal error and says nothing. */
function toErrorCode(error: unknown): ErrorCode {
  if (error instanceof AppError) return error.code;
  const type = typeof error === "object" && error !== null && "type" in error ? String((error as { type: unknown }).type) : "";
  if (type === "entity.too.large") return "E_TOO_LARGE";
  if (type.startsWith("encoding.") || type.startsWith("request.") || type === "charset.unsupported" || type === "stream.encoding.set") return "E_VALIDATION";
  return "E_INTERNAL";
}
