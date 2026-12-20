"""The numbers of SPEC.md section 4 as pure functions."""
from collections.abc import Iterable

FLAG_AT = 0.5
BLOCK_AT = 0.9
MIXED_LOW = 0.4
MIXED_HIGH = 0.6
DISAGREE_POSITIVE_STARS_MAX_P = 0.2
DISAGREE_NEGATIVE_STARS_MIN_P = 0.8

_ORDER = {"allow": 0, "flag": 1, "block": 2}


def decide(score: float) -> str:
    if score >= BLOCK_AT:
        return "block"
    if score >= FLAG_AT:
        return "flag"
    return "allow"


def sentiment_label(p_positive: float) -> str:
    if p_positive > MIXED_HIGH:
        return "positive"
    if p_positive < MIXED_LOW:
        return "negative"
    return "mixed"


def is_disagreement(stars: int | None, p_positive: float) -> bool:
    if stars in (4, 5):
        return p_positive <= DISAGREE_POSITIVE_STARS_MAX_P
    if stars in (1, 2):
        return p_positive >= DISAGREE_NEGATIVE_STARS_MIN_P
    return False


def worst(decisions: Iterable[str]) -> str:
    return max(decisions, key=_ORDER.__getitem__, default="allow")
