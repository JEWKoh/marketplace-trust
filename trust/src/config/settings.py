"""Reads the environment once at start. A missing or short token refuses the start (NF-ZT-06).

There is no flag that turns the token check off.
"""
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path

LISTEN_HOST = "127.0.0.1"
LISTEN_PORT = 4006
MIN_TOKEN_LENGTH = 32

# The three tokens trust receives, one per calling service (SPEC.md sections 6.3 and 15).
TOKEN_VARIABLES: dict[str, str] = {
    "catalog": "TOKEN_CATALOG_TO_TRUST",
    "community": "TOKEN_COMMUNITY_TO_TRUST",
    "orders": "TOKEN_ORDERS_TO_TRUST",
}


class ConfigError(Exception):
    """A configuration problem. The message names the variable and never holds a value."""

    def __init__(self, variable: str, reason: str) -> None:
        super().__init__(f"{variable}: {reason}")
        self.variable = variable


@dataclass(frozen=True)
class Config:
    host: str
    port: int
    model_dir: Path
    tokens: dict[str, str]

    @property
    def token_variables(self) -> list[str]:
        return list(TOKEN_VARIABLES.values())


def _required(env: Mapping[str, str], name: str) -> str:
    value = env.get(name)
    if value is None or value == "":
        raise ConfigError(name, "is not set")
    return value


def load_config(env: Mapping[str, str]) -> Config:
    host = env.get("HOST", LISTEN_HOST)
    if host != LISTEN_HOST:
        raise ConfigError("HOST", f"must be {LISTEN_HOST}")
    tokens: dict[str, str] = {}
    seen: set[str] = set()
    for caller, name in TOKEN_VARIABLES.items():
        value = _required(env, name)
        if len(value) < MIN_TOKEN_LENGTH:
            raise ConfigError(name, f"must have at least {MIN_TOKEN_LENGTH} characters")
        if value in seen:
            raise ConfigError(name, "must differ from the other tokens")
        seen.add(value)
        tokens[caller] = value
    return Config(host=host, port=LISTEN_PORT, model_dir=Path(_required(env, "MODEL_DIR")), tokens=tokens)
