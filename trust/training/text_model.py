"""One text model: TF-IDF and logistic regression with scikit-learn defaults, exported as a JSON file.

The file holds numbers and text keys only (design.md 2.4). No pickle or joblib file is written.
"""
import json
from collections.abc import Sequence
from pathlib import Path
from typing import Any

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression

FORMAT_VERSION = 1
MAX_FEATURES = 20000  # keeps each model file well under the 5 MB cap
THRESHOLDS: dict[str, dict[str, float]] = {
    "injection": {"flag": 0.5, "block": 0.9},
    "toxicity": {"flag": 0.5, "block": 0.9},
    "spam": {"flag": 0.5, "block": 0.9},
    "sentiment": {"mixed_low": 0.4, "mixed_high": 0.6},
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
    vectorizer = TfidfVectorizer(max_features=MAX_FEATURES)  # defaults: lowercase, (?u)\b\w\w+\b, L2 norm
    x_train = vectorizer.fit_transform(train_texts)
    classifier = LogisticRegression(random_state=seed).fit(x_train, list(train_labels))
    predicted = [int(v) for v in classifier.predict(vectorizer.transform(test_texts))]
    document: dict[str, Any] = {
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
            "train_size": len(train_texts),
            "test_size": len(test_texts),
            "seed": seed,
        },
    }
    return document, predicted


def write_model(document: dict[str, Any], path: Path) -> Path:
    path = Path(path)
    path.write_text(json.dumps(document, sort_keys=True) + "\n", encoding="utf-8")
    return path
