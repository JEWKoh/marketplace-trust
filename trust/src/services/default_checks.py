"""The text checks of SPEC.md section 8, as handlers on loaded models."""
from collections.abc import Mapping

from src.domain.checks import CheckResult, HandlerOutput, SentimentResult
from src.domain.decisions import decide, is_disagreement, sentiment_label
from src.domain.model_file import LoadedModel
from src.domain.rules import injection_check
from src.services.checks import CheckRegistry


class InjectionHandler:
    name = "injection"

    def __init__(self, model: LoadedModel) -> None:
        self._model = model.model

    def applies(self, context: str) -> bool:
        return context in ("listing", "message")  # SPEC.md section 8: listing descriptions and messages

    def run(self, text: str, stars: int | None) -> HandlerOutput:
        return HandlerOutput(check=injection_check(self._model.probability(text), text))


class ModelScoreHandler:
    """A model score checked against the flag and block thresholds, for the toxicity and spam checks."""

    def __init__(self, name: str, reason: str, model: LoadedModel) -> None:
        self.name = name
        self._reason = reason
        self._model = model.model

    def applies(self, context: str) -> bool:
        return context in ("listing", "message", "review")

    def run(self, text: str, stars: int | None) -> HandlerOutput:
        score = self._model.probability(text)
        decision = decide(score)
        return HandlerOutput(check=CheckResult(self.name, score, decision, "none" if decision == "allow" else self._reason))


class SentimentHandler:
    """Adds the label and the disagreement flag for reviews. It adds no check, so it never changes the decision."""

    name = "sentiment"

    def __init__(self, model: LoadedModel) -> None:
        self._model = model.model

    def applies(self, context: str) -> bool:
        return context == "review"

    def run(self, text: str, stars: int | None) -> HandlerOutput:
        p_positive = self._model.probability(text)
        return HandlerOutput(sentiment=SentimentResult(sentiment_label(p_positive), p_positive), disagreement=is_disagreement(stars, p_positive))


def build_registry(models: Mapping[str, LoadedModel]) -> CheckRegistry:
    registry = CheckRegistry()
    registry.register(InjectionHandler(models["injection"]))
    registry.register(ModelScoreHandler("toxicity", "toxicity_model", models["toxicity"]))
    registry.register(ModelScoreHandler("spam", "spam_model", models["spam"]))
    registry.register(SentimentHandler(models["sentiment"]))
    return registry
