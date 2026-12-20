"""A sliding window counter per key, in memory. The clock is passed in so tests need no waiting."""
import math
from collections.abc import Callable
from dataclasses import dataclass


@dataclass(frozen=True)
class LimitResult:
    allowed: bool
    retry_after_seconds: int


class RateLimiter:
    def __init__(self, now_ms: Callable[[], float], maximum: int, window_seconds: int) -> None:
        self._now = now_ms
        self._max = maximum
        self._window_ms = window_seconds * 1000
        self._hits: dict[str, list[float]] = {}
        self._last_sweep = now_ms()

    def _recent(self, key: str) -> list[float]:
        cutoff = self._now() - self._window_ms
        kept = [t for t in self._hits.get(key, []) if t > cutoff]
        if kept:
            self._hits[key] = kept
        else:
            self._hits.pop(key, None)
        return kept

    def _sweep(self) -> None:
        if self._now() - self._last_sweep < self._window_ms:
            return
        self._last_sweep = self._now()
        for key in list(self._hits):
            self._recent(key)

    def hit(self, key: str) -> LimitResult:
        """Counts the attempt when it is allowed."""
        self._sweep()
        kept = self._recent(key)
        if len(kept) >= self._max:
            wait = math.ceil((kept[0] + self._window_ms - self._now()) / 1000)
            return LimitResult(False, max(1, wait))
        self._hits[key] = [*kept, self._now()]
        return LimitResult(True, 0)
