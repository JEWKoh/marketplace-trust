import { randomUUID } from "node:crypto";
import express, { type Express, type NextFunction, type Request, type Response } from "express";
import type { ZodType } from "zod";
import type { Caller } from "../config/env.js";
import { AttemptLimits } from "../domain/attempt-limits.js";
import { AppError, errorStatus, safeMessages, type ErrorCode } from "../domain/errors.js";
import { formatLogLine } from "../domain/log.js";
import { RateLimiter, type LimitResult } from "../domain/rate-limiter.js";
import { emptyRequest, lookupQuery, resolveRequest, signInRequest, signUpRequest, userIdParam } from "../domain/schemas.js";
import type { IdentityService, SessionUser } from "../services/identity-service.js";
import { clientIpOf } from "./client-ip.js";
import { authenticate } from "./service-auth.js";

const bodyLimitBytes = 16384;
const cookieCap = 4096;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface AppDeps {
  config: { webOrigin: string; tokens: Record<Caller, string> };
  service: IdentityService;
  checkDatabase: () => Promise<void>;
  log: (line: string) => void;
  now: () => number;
  limits?: { addressMax?: number; clientIpMax?: number };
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
  caller: Caller;
  ip: string;
  session: SessionUser | undefined;
}

interface RouteSpec {
  method: "get" | "post";
  path: string;
  /** Which services may call it (SPEC.md section 6.4). */
  callers: readonly Caller[];
  /** State-changing requests from the browser carry an Origin that must be the web origin. */
  origin: boolean;
  /** User endpoints are limited per client IP. */
  userEndpoint: boolean;
  /** The session cookie is read from X-User-Cookie and must resolve. */
  session: boolean;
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

function setCookies(res: Response, cookies: string[]): void {
  for (const cookie of cookies) res.append("Set-Cookie", cookie);
}

/** Builds the HTTP app. The checks run in the order of SPEC.md section 5.4. */
export function createApp(deps: AppDeps): Express {
  const { config, service } = deps;
  const addressLimiter = new RateLimiter(deps.now, deps.limits?.addressMax ?? 600, 60);
  const clientIpLimiter = new RateLimiter(deps.now, deps.limits?.clientIpMax ?? 120, 60);
  const attempts = new AttemptLimits(deps.now);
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
      path: "/v1/sign-up",
      callers: ["web"],
      origin: true,
      userEndpoint: true,
      session: false,
      handle: async ({ req, res, ip }) => {
        const input = validate(signUpRequest, readJson(req));
        const limit = attempts.signUp(ip);
        if (!limit.allowed) throw rateLimited(limit);
        const result = await service.signUp(input, config.webOrigin);
        setCookies(res, result.setCookies);
        res.status(201).json({ user: result.user });
      },
    },
    {
      method: "post",
      path: "/v1/sign-in",
      callers: ["web"],
      origin: true,
      userEndpoint: true,
      session: false,
      handle: async ({ req, res, ip }) => {
        const input = validate(signInRequest, readJson(req));
        const limit = attempts.signIn(ip, input.email);
        if (!limit.allowed) throw rateLimited(limit);
        try {
          const result = await service.signIn(input, config.webOrigin);
          setCookies(res, result.setCookies);
          res.status(200).json({ user: result.user });
        } catch (error) {
          if (error instanceof AppError && error.code === "E_UNAUTHENTICATED") attempts.signInFailed(input.email);
          throw error;
        }
      },
    },
    {
      method: "post",
      path: "/v1/sign-out",
      callers: ["web"],
      origin: true,
      userEndpoint: true,
      session: true,
      handle: async ({ req, res }) => {
        validate(emptyRequest, readJson(req) ?? {});
        const cookies = await service.signOut(req.get("x-user-cookie") ?? "", config.webOrigin);
        setCookies(res, cookies);
        res.status(200).json({});
      },
    },
    {
      method: "post",
      path: "/v1/me/seller",
      callers: ["web"],
      origin: true,
      userEndpoint: true,
      session: true,
      handle: async ({ req, res, session }) => {
        validate(emptyRequest, readJson(req) ?? {});
        if (session === undefined) throw new AppError("E_UNAUTHENTICATED");
        res.status(200).json(await service.becomeSeller(session.userId));
      },
    },
    {
      method: "post",
      path: "/internal/v1/session/resolve",
      callers: ["web", "catalog", "community", "orders", "moderation"],
      origin: false,
      userEndpoint: false,
      session: false,
      handle: async ({ req, res }) => {
        const input = validate(resolveRequest, readJson(req));
        res.status(200).json(await service.resolve(input.cookie));
      },
    },
    {
      method: "get",
      path: "/internal/v1/users/lookup",
      callers: ["catalog", "community", "orders"],
      origin: false,
      userEndpoint: false,
      session: false,
      handle: async ({ req, res }) => {
        const query = validate(lookupQuery, { ...req.query });
        res.status(200).json(await service.lookupSeedUser(query.email));
      },
    },
    {
      method: "get",
      path: "/internal/v1/users/:id",
      callers: ["web", "catalog", "community", "orders"],
      origin: false,
      userEndpoint: false,
      session: false,
      handle: async ({ req, res }) => {
        const id = validate(userIdParam, req.params["id"]);
        res.status(200).json(await service.publicUser(id));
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
      // 4. Origin, web only, state-changing requests.
      if (spec.origin && req.get("origin") !== config.webOrigin) throw new AppError("E_ORIGIN");
      // 5. Client IP limit on user endpoints.
      const ip = clientIpOf(caller, req.get("x-client-ip"), req.socket.remoteAddress);
      if (spec.userEndpoint) {
        const limit = clientIpLimiter.hit(ip);
        if (!limit.allowed) throw rateLimited(limit);
      }
      // 6. Session.
      let session: SessionUser | undefined;
      if (spec.session) {
        const cookie = req.get("x-user-cookie") ?? "";
        if (cookie.length > cookieCap) throw new AppError("E_VALIDATION");
        session = await service.resolve(cookie);
      }
      // 7. Token permission for the endpoint.
      if (!spec.callers.includes(caller)) throw new AppError("E_FORBIDDEN");
      // 8 to 11. Validation, lookup and rules run in the handler.
      await spec.handle({ req, res, caller, ip, session });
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

/** Body parser errors are known by their type. Anything else is an internal error and says nothing. */
function toErrorCode(error: unknown): ErrorCode {
  if (error instanceof AppError) return error.code;
  const type = typeof error === "object" && error !== null && "type" in error ? String((error as { type: unknown }).type) : "";
  if (type === "entity.too.large") return "E_TOO_LARGE";
  if (type.startsWith("encoding.") || type.startsWith("request.") || type === "charset.unsupported" || type === "stream.encoding.set") return "E_VALIDATION";
  return "E_INTERNAL";
}
