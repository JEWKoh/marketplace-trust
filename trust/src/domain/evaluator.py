"""Plain evaluation that reproduces scikit-learn's probability (F-TRU-08): TF-IDF with logistic regression for text, a decision tree for fraud.

The text model follows TfidfVectorizer: lower case, token pattern, word pairs, optional sublinear term frequency, idf, L2 norm.
"""
import math
import re
from collections import Counter
from collections.abc import Mapping, Sequence


class TextModel:
    def __init__(
        self,
        vocabulary: Mapping[str, int],
        idf: Sequence[float],
        coef: Sequence[float],
        intercept: float,
        ngram_range: tuple[int, int],
        token_pattern: str,
        lowercase: bool,
        sublinear_tf: bool,
    ) -> None:
        self._vocabulary = dict(vocabulary)
        self._weight = {term: (idf[index], coef[index]) for term, index in self._vocabulary.items()}
        self._intercept = intercept
        self._ngram_range = ngram_range
        self._tokens = re.compile(token_pattern)
        self._lowercase = lowercase
        self._sublinear = sublinear_tf

    def _terms(self, text: str) -> list[str]:
        words = self._tokens.findall(text.lower() if self._lowercase else text)
        low, high = self._ngram_range
        terms = list(words) if low == 1 else []
        for size in range(max(low, 2), min(high, len(words)) + 1):
            terms.extend(" ".join(words[i : i + size]) for i in range(len(words) - size + 1))
        return terms

    def probability(self, text: str) -> float:
        counts = Counter(term for term in self._terms(text) if term in self._weight)
        values: list[tuple[float, float]] = []
        for term, count in counts.items():
            tf = 1.0 + math.log(count) if self._sublinear else float(count)
            idf, coefficient = self._weight[term]
            values.append((tf * idf, coefficient))
        norm = math.sqrt(sum(value * value for value, _ in values))
        z = self._intercept + (sum(value * coefficient for value, coefficient in values) / norm if norm > 0 else 0.0)
        if z >= 0:
            return 1.0 / (1.0 + math.exp(-z))
        e = math.exp(z)
        return e / (1.0 + e)


class FraudTree:
    """A decision tree on the seven order features. The score is the value of the leaf an order reaches (D-93).

    It reproduces scikit-learn's `predict_proba` of a fitted DecisionTreeClassifier (F-TRU-08): an order goes to the
    left child when the value of the node's feature is at or below the node's threshold, else to the right child.
    `nodes` come from a checked file: a list of `{feature, threshold, left, right}` inner nodes and `{probability}` leaves.
    The tree is walked from nodes[0]. Because every value comes from a leaf, a score never leaves the range of the leaf values.
    """

    def __init__(self, feature_names: Sequence[str], nodes: Sequence[Mapping[str, float]]) -> None:
        self.feature_names = tuple(feature_names)
        self._nodes = tuple(nodes)

    def probability(self, features: Mapping[str, float]) -> float:
        index = 0
        for _ in range(len(self._nodes)):  # a checked tree reaches a leaf in at most its depth, so this bound is never hit
            node = self._nodes[index]
            if "probability" in node:
                return float(node["probability"])
            value = features[self.feature_names[int(node["feature"])]]
            index = int(node["left"] if value <= node["threshold"] else node["right"])
        raise ValueError("the tree has no leaf on this path")
