"""HTTP only: parse, call a service, answer. The checks run in the order of SPEC.md section 5.4."""
import json
import uuid
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from typing import Any

from fastapi import FastAPI, Request
from pydantic import ValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from trust_models import OrderScoreRequest, TextScoreRequest

from src.domain.errors import AppError
from src.domain.log import format_log_line
from src.domain.model_file import LoadedFraudModel, LoadedModel
from src.domain.rate_limiter import RateLimiter
from src.routes.service_auth import authenticate
from src.services.checks import CheckRegistry
from src.services.scoring import score_order, score_text

BODY_LIMIT_BYTES = 16384
ADDRESS_LIMIT = 600
WINDOW_SECONDS = 60
CONTEXT_KEY = "trust.context"
FIXED_HEADERS = [(b"x-content-type-options", b"nosniff"), (b"cache-control", b"no-store")]

# SPEC.md section 6.4: which service may call which endpoint.
TEXT_SCORE_CALLERS = frozenset({"catalog", "community"})
ORDER_SCORE_CALLERS = frozenset({"orders"})
MODELS_CALLERS = frozenset({"catalog", "community", "orders"})


@dataclass
class AppDeps:
    tokens: Mapping[str, str]
    registry: CheckRegistry
    models: Mapping[str, LoadedModel]
    fraud: LoadedFraudModel
    log: Callable[[str], None]
    now: Callable[[], float]  # milliseconds
    ready: Callable[[], bool] = lambda: True
    address_limit: int = ADDRESS_LIMIT


@dataclass
class RequestContext:
    request_id: str
    started_at: float
    route: str = "unmatched"
    caller: str | None = None
    code: str | None = None
    extra: dict[str, Any] = field(default_factory=dict)


def _valid_uuid(value: str | None) -> bool:
    if value is None:
        return False
    try:
        return str(uuid.UUID(value)) == value.lower()
    except ValueError:
        return False


def error_response(code: str, request_id: str, retry_after: int | None = None) -> JSONResponse:
    error = AppError(code, retry_after)
    headers = {"Retry-After": str(retry_after)} if retry_after is not None else None
    return JSONResponse({"error": {"code": code, "message": error.message, "requestId": request_id}}, status_code=error.status, headers=headers)


class RequestPipeline:
    """Request id, fixed headers, the address limit before the body is read, one log line, and a generic 500."""

    def __init__(self, app: ASGIApp, deps: AppDeps) -> None:
        self.app = app
        self.deps = deps
        self.address_limiter = RateLimiter(deps.now, deps.address_limit, WINDOW_SECONDS)

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        headers = {k.decode("latin-1").lower(): v.decode("latin-1") for k, v in scope["headers"]}
        sent_id = headers.get("x-request-id")
        request_id = sent_id.lower() if _valid_uuid(sent_id) and sent_id else str(uuid.uuid4())
        context = RequestContext(request_id=request_id, started_at=self.deps.now())
        scope[CONTEXT_KEY] = context
        status = 0

        async def send_with_headers(message: Message) -> None:
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
                kept = [(k, v) for k, v in message["headers"] if k.lower() not in (b"x-request-id", b"x-content-type-options", b"cache-control")]
                message = {**message, "headers": [*kept, (b"x-request-id", request_id.encode()), *FIXED_HEADERS]}
            await send(message)

        try:
            client = scope.get("client")
            limited = self.address_limiter.hit(client[0] if client else "unknown")
            if not limited.allowed:
                context.code = "E_RATE_LIMIT"
                await error_response("E_RATE_LIMIT", request_id, limited.retry_after_seconds)(scope, receive, send_with_headers)
            else:
                await self.app(scope, receive, send_with_headers)
        except Exception:  # noqa: BLE001 - the answer and the log never hold the error itself (NF-SEC-15)
            context.code = "E_INTERNAL"
            if status == 0:
                await error_response("E_INTERNAL", request_id)(scope, receive, send_with_headers)
            status = status or 500
        finally:
            route = scope.get("route")
            context.route = getattr(route, "path", None) or context.route
            level = "error" if status >= 500 else "warn" if status >= 400 else "info"
            self.deps.log(
                format_log_line(
                    {
                        "time": _iso(self.deps.now()),
                        "level": level,
                        "requestId": request_id,
                        "method": scope["method"],
                        "route": context.route,
                        "status": status,
                        "durationMs": int(self.deps.now() - context.started_at),
                        "caller": context.caller,
                        "code": context.code,
                    }
                )
            )


def _iso(ms: float) -> str:
    from datetime import datetime, timezone

    return datetime.fromtimestamp(ms / 1000, tz=timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def _context(request: Request) -> RequestContext:
    return request.scope[CONTEXT_KEY]  # type: ignore[no-any-return]


async def _guard(request: Request, deps: AppDeps, allowed: frozenset[str]) -> bytes:
    """Body size, then token, then the token's permission for this endpoint."""
    declared = request.headers.get("content-length")
    if declared is not None and declared.isdigit() and int(declared) > BODY_LIMIT_BYTES:
        raise AppError("E_TOO_LARGE")
    body = bytearray()
    async for chunk in request.stream():
        body.extend(chunk)
        if len(body) > BODY_LIMIT_BYTES:
            raise AppError("E_TOO_LARGE")
    caller = authenticate(request.headers.get("authorization"), deps.tokens)
    if caller is None:
        raise AppError("E_SERVICE_AUTH")
    _context(request).caller = caller
    if caller not in allowed:
        raise AppError("E_FORBIDDEN")
    return bytes(body)


def create_app(deps: AppDeps) -> FastAPI:
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)

    @app.exception_handler(AppError)
    async def on_app_error(request: Request, error: AppError) -> JSONResponse:
        context = _context(request)
        context.code = error.code
        return error_response(error.code, context.request_id, error.retry_after_seconds)

    @app.exception_handler(StarletteHTTPException)
    async def on_http_error(request: Request, error: StarletteHTTPException) -> JSONResponse:
        context = _context(request)
        context.code = "E_NOT_FOUND"
        return error_response("E_NOT_FOUND", context.request_id)

    @app.get("/health")
    async def health() -> dict[str, str]:
        if not deps.ready():
            raise AppError("E_UPSTREAM")
        return {"status": "ok"}

    @app.post("/v1/text/score")
    async def text_score(request: Request) -> JSONResponse:
        raw = await _guard(request, deps, TEXT_SCORE_CALLERS)
        try:
            parsed = TextScoreRequest.model_validate(json.loads(raw))
        except (ValueError, ValidationError):
            raise AppError("E_VALIDATION") from None
        return JSONResponse(score_text(deps.registry, parsed.context, parsed.text, parsed.stars))

    @app.post("/v1/orders/score")
    async def order_score(request: Request) -> JSONResponse:
        raw = await _guard(request, deps, ORDER_SCORE_CALLERS)
        try:
            parsed = OrderScoreRequest.model_validate(json.loads(raw))
        except (ValueError, ValidationError):
            raise AppError("E_VALIDATION") from None
        return JSONResponse(score_order(deps.fraud, parsed.model_dump()))

    @app.get("/v1/models")
    async def models(request: Request) -> JSONResponse:
        await _guard(request, deps, MODELS_CALLERS)
        listed = [{"name": m.name, "version": str(m.format_version), "sha256": m.sha256} for m in sorted(deps.models.values(), key=lambda m: m.name)]
        return JSONResponse({"models": listed})

    app.add_middleware(RequestPipeline, deps=deps)
    return app
