"""Runs every handler that applies and builds the response. It knows no concrete check (NF-COD-04)."""
from collections.abc import Mapping
from typing import Any

from trust_models import OrderScoreResponse, TextScoreResponse

from src.domain.decisions import worst
from src.domain.model_file import LoadedFraudModel
from src.services.checks import CheckRegistry

MISMATCH_REASON = "rating_text_mismatch"


def score_text(registry: CheckRegistry, context: str, text: str, stars: int | None) -> dict[str, Any]:
    outputs = [handler.run(text, stars) for handler in registry.handlers_for(context)]
    checks = [out.check for out in outputs if out.check is not None]
    flags = [out.disagreement for out in outputs if out.disagreement is not None]
    disagreement = any(flags) if flags else None

    decision = worst(check.decision for check in checks)
    reason = next((check.reason for check in checks if check.decision == decision), "none") if decision != "allow" else "none"
    if decision == "allow" and disagreement:
        reason = MISMATCH_REASON
    queue_priority = "normal" if decision != "allow" else ("low" if disagreement else None)

    body: dict[str, Any] = {
        "checks": [{"name": c.name, "score": c.score, "decision": c.decision, "reason": c.reason} for c in checks],
        "decision": decision,
        "reason": reason,
        "queuePriority": queue_priority,
    }
    for out in outputs:
        body.update(out.response_fields())
    if disagreement is not None:
        body["disagreement"] = disagreement
    # The response is checked against the contract before it leaves (NF-SEC-01).
    return TextScoreResponse.model_validate(body).model_dump(mode="json", exclude_unset=True)


def score_order(fraud: LoadedFraudModel, features: Mapping[str, int]) -> dict[str, Any]:
    """Fraud probability and decision: flag at the stored threshold and below the block threshold, block at or above it."""
    score = fraud.model.probability(features)
    if score >= fraud.block_threshold:
        decision, reason = "block", "fraud_high"
    elif score >= fraud.flag_threshold:
        decision, reason = "flag", "fraud_cost_threshold"
    else:
        decision, reason = "allow", "none"
    body = {
        "score": score,
        "decision": decision,
        "reason": reason,
        "thresholds": {"flag": fraud.flag_threshold, "block": fraud.block_threshold},
    }
    return OrderScoreResponse.model_validate(body).model_dump(mode="json")
