"""Plain types shared by the check handlers and the runner."""
from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class CheckResult:
    name: str
    score: float
    decision: str  # allow, flag or block
    reason: str


@dataclass(frozen=True)
class SentimentResult:
    label: str  # positive, mixed or negative
    p_positive: float


@dataclass(frozen=True)
class HandlerOutput:
    """What one handler adds to a response. A handler fills only the parts it owns."""

    check: CheckResult | None = None
    sentiment: SentimentResult | None = None
    disagreement: bool | None = None


class CheckHandler(Protocol):
    name: str

    def applies(self, context: str) -> bool: ...

    def run(self, text: str, stars: int | None) -> HandlerOutput: ...
