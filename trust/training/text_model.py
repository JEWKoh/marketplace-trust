"""One text model: TF-IDF and logistic regression with the SPEC.md section 14 settings, exported as a JSON file.

The file holds numbers and text keys only (design.md 2.4). No pickle or joblib file is written.
"""
import json
from collections.abc import Sequence
from pathlib import Path
from typing import Any

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression

FORMAT_VERSION = 1
# Words and word pairs, sublinear term frequency, L2 norm, C 1.0 (SPEC.md section 14). The caps also keep each file under 5 MB.
MAX_FEATURES = {"sentiment": 20000, "toxicity": 20000, "spam": 5000, "injection": 5000}
THRESHOLDS: dict[str, dict[str, float]] = {
    "injection": {"flag": 0.5, "block": 0.9},
    "toxicity": {"flag": 0.5, "block": 0.9},
    "spam": {"flag": 0.5, "block": 0.9},
    "sentiment": {"mixed_low": 0.4, "mixed_high": 0.6},
}


def fit_text_model(
    name: str, train_texts: Sequence[str], train_labels: Sequence[int], seed: int
) -> tuple[TfidfVectorizer, LogisticRegression]:
    vectorizer = TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True, max_features=MAX_FEATURES[name])  # lowercase, default token pattern, L2 norm
    x_train = vectorizer.fit_transform(train_texts)
    classifier = LogisticRegression(C=1.0, random_state=seed).fit(x_train, list(train_labels))
    return vectorizer, classifier


def build_document(
    name: str,
    vectorizer: TfidfVectorizer,
    classifier: LogisticRegression,
    train_size: int,
    test_size: int,
    seed: int,
    dataset_files: Sequence[str],
) -> dict[str, Any]:
    return {
        "format_version": FORMAT_VERSION,
        "kind": "text",
        "name": name,
        "vocabulary": {term: int(index) for term, index in sorted(vectorizer.vocabulary_.items())},
        "idf": [float(v) for v in vectorizer.idf_],
        "coef": [float(v) for v in classifier.coef_[0]],
        "intercept": float(classifier.intercept_[0]),
        "ngram_range": list(vectorizer.ngram_range),
        "token_pattern": vectorizer.token_pattern,
        "lowercase": bool(vectorizer.lowercase),
        "sublinear_tf": bool(vectorizer.sublinear_tf),
        "thresholds": THRESHOLDS[name],
        "training": {
            "dataset_files": list(dataset_files),
            "train_size": train_size,
            "test_size": test_size,
            "seed": seed,
        },
    }


def train_text_model(
    name: str,
    train_texts: Sequence[str],
    train_labels: Sequence[int],
    test_texts: Sequence[str],
    seed: int,
    dataset_files: Sequence[str],
) -> tuple[dict[str, Any], list[int]]:
    """Returns the model document and the predicted labels of the test texts."""
    vectorizer, classifier = fit_text_model(name, train_texts, train_labels, seed)
    predicted = [int(v) for v in classifier.predict(vectorizer.transform(test_texts))]
    document = build_document(name, vectorizer, classifier, len(train_texts), len(test_texts), seed, dataset_files)
    return document, predicted


def write_model(document: dict[str, Any], path: Path) -> Path:
    path = Path(path)
    path.write_text(json.dumps(document, sort_keys=True) + "\n", encoding="utf-8")
    return path
