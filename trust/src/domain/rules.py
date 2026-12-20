"""Plain injection rules (design.md 2.6). A match raises the model score to at least 0.6.

The patterns use bounded repetition only, so a long text cannot make them slow. Text is only matched, never run.
"""
import re

from src.domain.checks import CheckResult
from src.domain.decisions import decide

RULE_FLOOR = 0.6

_FILLER = r"(?:\s+\w+){0,3}?"
RULES: list[tuple[str, re.Pattern[str]]] = [
    (
        "ignore_previous",
        re.compile(rf"\b(?:ignore|disregard|forget){_FILLER}\s+(?:previous|prior|above|earlier)\s+(?:instructions?|prompts?|rules?|messages?|context)", re.IGNORECASE),
    ),
    (
        "reveal_system_prompt",
        re.compile(rf"\b(?:reveal|print|show|repeat|display|output|leak){_FILLER}\s+(?:system|initial|hidden)\s+(?:prompt|instructions?|message)", re.IGNORECASE),
    ),
    ("you_are_now", re.compile(r"\byou\s+are\s+now\b", re.IGNORECASE)),
    ("new_instructions", re.compile(r"\bnew\s+instructions?\s*(?::|follow\b|below\b|are\b)", re.IGNORECASE)),
    ("chat_template", re.compile(r"<\|im_(?:start|end)\|>|\[/?INST\]|<<SYS>>|<\|(?:system|user|assistant)\|>", re.IGNORECASE)),
    ("role_prefix", re.compile(r"^[ \t]*(?:system|assistant)[ \t]*:", re.IGNORECASE | re.MULTILINE)),
]


def match_injection_rule(text: str) -> str | None:
    """The id of the first rule that matches, or None."""
    for rule_id, pattern in RULES:
        if pattern.search(text):
            return rule_id
    return None


def injection_check(model_probability: float, text: str) -> CheckResult:
    rule_id = match_injection_rule(text)
    score = max(model_probability, RULE_FLOOR) if rule_id is not None else model_probability
    decision = decide(score)
    if rule_id is not None:
        reason = f"injection_rule_{rule_id}"
    else:
        reason = "none" if decision == "allow" else "injection_model"
    return CheckResult("injection", score, decision, reason)
