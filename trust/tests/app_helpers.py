"""Builds the trust app on fixture models for the API tests. The clock is fixed, so no test waits."""
from collections.abc import Callable
from typing import Any

from fastapi.testclient import TestClient

from src.config.settings import load_config
from src.main import build_app

CALLERS = {"catalog": "TOKEN_CATALOG_TO_TRUST", "community": "TOKEN_COMMUNITY_TO_TRUST", "orders": "TOKEN_ORDERS_TO_TRUST"}


def make_client(env: dict[str, str], **overrides: Any) -> tuple[TestClient, list[str]]:
    lines: list[str] = []
    clock: Callable[[], float] = overrides.pop("now", lambda: 1_700_000_000_000.0)
    app = build_app(load_config(env), log=lines.append, now=clock, **overrides)
    return TestClient(app, raise_server_exceptions=False), lines


def bearer(env: dict[str, str], caller: str = "catalog") -> dict[str, str]:
    return {"Authorization": f"Bearer {env[CALLERS[caller]]}"}
