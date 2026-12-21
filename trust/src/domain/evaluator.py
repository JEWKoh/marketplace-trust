"""Plain TF-IDF and logistic regression evaluation that reproduces scikit-learn's probability (F-TRU-08).

It follows TfidfVectorizer: lower case, token pattern, word pairs, optional sublinear term frequency, idf, L2 norm.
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


class FraudModel:
    """Plain logistic regression on standardised numbers. It reproduces scikit-learn's probability (F-TRU-08)."""

    def __init__(
        self,
        feature_names: Sequence[str],
        mean: Sequence[float],
        scale: Sequence[float],
        coef: Sequence[float],
        intercept: float,
    ) -> None:
        self.feature_names = tuple(feature_names)
        self._terms = tuple(zip(self.feature_names, mean, scale, coef))
        self._intercept = intercept

    def probability(self, features: Mapping[str, float]) -> float:
        z = self._intercept + sum(c * (features[name] - m) / s for name, m, s, c in self._terms)
        if z >= 0:
            return 1.0 / (1.0 + math.exp(-z))
        e = math.exp(z)
        return e / (1.0 + e)
