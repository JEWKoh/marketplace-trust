"""Pydantic models for the trust contracts.

Same shapes as the zod schemas in this folder. Both languages are run against the same
example files (NF-CON-01, T-CON-003). The trust service imports these models in Part 5.
"""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Decision = Literal["allow", "flag", "block"]
TEXT_REASON = r"^(none|injection_rule_[a-z0-9_]+|injection_model|toxicity_model|spam_model|rating_text_mismatch)$"
ORDER_REASON = r"^(none|fraud_cost_threshold|fraud_high)$"


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class TextScoreRequest(Strict):
    context: Literal["listing", "message", "review"]
    text: str = Field(min_length=1, max_length=2000)
    stars: int | None = Field(default=None, ge=1, le=5)


class TextCheck(Strict):
    name: str = Field(min_length=1, max_length=40)
    score: float = Field(ge=0, le=1)
    decision: Decision
    reason: str = Field(pattern=TEXT_REASON)


class Sentiment(Strict):
    label: Literal["positive", "mixed", "negative"]
    pPositive: float = Field(ge=0, le=1)


class TextScoreResponse(Strict):
    checks: list[TextCheck]
    decision: Decision
    reason: str = Field(pattern=TEXT_REASON)
    sentiment: Sentiment | None = None
    disagreement: bool | None = None
    queuePriority: Literal["normal", "low"] | None  # required, may be null


class OrderScoreRequest(Strict):
    order_total_cents: int = Field(ge=0, le=100000000)
    item_count: int = Field(ge=1, le=10)
    max_quantity: int = Field(ge=1, le=10)
    account_age_days: int = Field(ge=0, le=36500)
    orders_last_24h: int = Field(ge=0, le=1000)
    hour_utc: int = Field(ge=0, le=23)
    country_changed: int = Field(ge=0, le=1)


class Thresholds(Strict):
    flag: float = Field(ge=0, le=1)
    block: float = Field(ge=0, le=1)


class OrderScoreResponse(Strict):
    score: float = Field(ge=0, le=1)
    decision: Decision
    reason: str = Field(pattern=ORDER_REASON)
    thresholds: Thresholds


class ModelInfo(Strict):
    name: str = Field(min_length=1, max_length=40)
    version: str = Field(min_length=1, max_length=40)
    sha256: str = Field(pattern=r"^[0-9a-f]{64}$")


class ModelList(Strict):
    models: list[ModelInfo]


MODELS: dict[tuple[str, str], type[Strict]] = {
    ("text-score", "request"): TextScoreRequest,
    ("text-score", "response"): TextScoreResponse,
    ("order-score", "request"): OrderScoreRequest,
    ("order-score", "response"): OrderScoreResponse,
    ("models", "response"): ModelList,
}
