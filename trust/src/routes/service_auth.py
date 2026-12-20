"""Finds which service sent the bearer token (NF-ZT-01)."""
import hashlib
import hmac
import re
from collections.abc import Mapping

_BEARER = re.compile(r"^Bearer (\S+)$")


def _digest(text: str) -> bytes:
    return hashlib.sha256(text.encode("utf-8")).digest()


def authenticate(header: str | None, tokens: Mapping[str, str]) -> str | None:
    """Every token is compared in constant time and the loop never stops early, so time does not show which one was close."""
    matched = _BEARER.match(header or "")
    presented = _digest(matched.group(1) if matched else "")
    found: str | None = None
    for caller, expected in tokens.items():
        same = hmac.compare_digest(presented, _digest(expected))
        if same and matched is not None and found is None:
            found = caller
    return found
