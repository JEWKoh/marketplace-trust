"""Pydantic models for the trust contracts.

Same shapes as the zod schemas in this folder. Both languages are run against the same
example files (NF-CON-01, T-CON-003). The trust service imports these models in Part 5.
"""
from __future__ import annotations

import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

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


class Scores(Strict):
    precision: float = Field(ge=0, le=1)
    recall: float = Field(ge=0, le=1)
    f1: float = Field(ge=0, le=1)


class MetricsEntry(Strict):
    name: str = Field(min_length=1, max_length=40)
    dataset_files: list[str] = Field(min_length=1)
    train_size: int = Field(ge=1)
    test_size: int = Field(ge=1)
    metrics: Scores
    baseline: Scores
    beats_baseline: bool
    negative: bool

    @model_validator(mode="after")
    def _consistent(self) -> "MetricsEntry":
        for file_name in self.dataset_files:
            if not re.fullmatch(r"[A-Za-z0-9._-]{1,100}", file_name):
                raise ValueError("dataset file name must be a plain file name")
        if self.negative == self.beats_baseline:
            raise ValueError("negative must be the opposite of beats_baseline")
        if self.beats_baseline != (self.metrics.f1 > self.baseline.f1):
            raise ValueError("beats_baseline must say whether F1 is above the baseline F1")
        return self


class CostRow(Strict):
    threshold: float = Field(ge=0, le=1)
    false_positives: int = Field(ge=0)
    false_negatives: int = Field(ge=0)
    total_cost: int = Field(ge=0)


class FraudTestResult(Strict):
    threshold: float = Field(ge=0, le=1)
    false_positives: int = Field(ge=0)
    false_negatives: int = Field(ge=0)
    total_cost: int = Field(ge=0)
    precision: float = Field(ge=0, le=1)
    recall: float = Field(ge=0, le=1)
    f1: float = Field(ge=0, le=1)
    hold_nothing_cost: int = Field(ge=0)
    hold_everything_cost: int = Field(ge=0)


class FraudVariant(Strict):
    class_weight: Literal["balanced"]
    cost_table: list[CostRow] = Field(min_length=19, max_length=19)
    chosen_threshold: float = Field(ge=0, le=1)
    test: FraudTestResult


class FraudSplit(Strict):
    train: int = Field(ge=1)
    validation: int = Field(ge=1)
    test: int = Field(ge=1)


class FraudShare(Strict):
    train: float = Field(ge=0, le=1)
    validation: float = Field(ge=0, le=1)
    test: float = Field(ge=0, le=1)


class FraudCosts(Strict):
    missed_fraud: int = Field(ge=1)
    held_genuine: int = Field(ge=1)


class FraudParity(Strict):
    rows: int = Field(ge=1)
    max_abs_diff: float = Field(ge=0)
    tolerance: float = Field(ge=0)
    passed: bool


class FraudDepthRow(Strict):
    max_depth: int = Field(ge=2, le=6)
    chosen_threshold: float = Field(ge=0, le=1)
    validation_cost: int = Field(ge=0)


class FraudModelInfo(Strict):
    """The decision tree of the fraud model (D-93): depth 2 to 6, at least 50 training rows per leaf, every depth tried."""

    type: Literal["decision_tree"]
    max_depth: int = Field(ge=2, le=6)
    min_samples_leaf: int = Field(ge=50)
    depth_search: list[FraudDepthRow] = Field(min_length=5, max_length=5)


class FraudReport(Strict):
    """The `fraud` part of metrics.json (F-TRU-13): model, split, cost table, chosen threshold, baselines, balanced variant."""

    seed: Literal[42]
    rows: int = Field(ge=1)
    fraud_rate: float = Field(ge=0, le=1)
    split: FraudSplit
    fraud_share: FraudShare
    costs: FraudCosts
    cost_table: list[CostRow] = Field(min_length=19, max_length=19)
    chosen_threshold: float = Field(ge=0, le=1)
    block_threshold: float = Field(ge=0, le=1)
    model: FraudModelInfo
    test: FraudTestResult
    balanced_variant: FraudVariant
    parity: FraudParity


class MetricsReport(Strict):
    """metrics.json (F-TRU-10, NF-ML-01). A file written by the training pipeline, not an HTTP body."""

    seed: Literal[42]
    models: list[MetricsEntry] = Field(min_length=1)
    fraud: FraudReport | None = None


MODELS: dict[tuple[str, str], type[Strict]] = {
    ("text-score", "request"): TextScoreRequest,
    ("text-score", "response"): TextScoreResponse,
    ("order-score", "request"): OrderScoreRequest,
    ("order-score", "response"): OrderScoreResponse,
    ("models", "response"): ModelList,
    ("metrics", "response"): MetricsReport,
}
