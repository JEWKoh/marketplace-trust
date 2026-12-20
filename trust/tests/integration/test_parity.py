"""F-TRU-08: the plain evaluation matches scikit-learn on every test row, within 0.000001 (K-5.3.1)."""
import json
from pathlib import Path

import pytest
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression

from model_fixtures import MODEL_NAMES, corpus
from src.domain.model_file import load_model, load_models

PARITY_TOLERANCE = 0.000001
# SPEC.md section 14: words and word pairs, sublinear term frequency, 20000 terms (sentiment, toxicity) or 5000 (spam, injection).
MAX_TERMS = {"sentiment": 20000, "toxicity": 20000, "spam": 5000, "injection": 5000}


def test_t_tru_022_plain_evaluation_matches_scikit_learn_on_every_test_row(fixture_model_dir: Path) -> None:
    models = load_models(fixture_model_dir)
    biggest = 0.0
    rows = 0
    for name in MODEL_NAMES:
        texts, labels = corpus(name)
        split = len(texts) * 3 // 4
        vectorizer = TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True, max_features=MAX_TERMS[name])
        classifier = LogisticRegression(C=1.0, random_state=42).fit(vectorizer.fit_transform(texts[:split]), labels[:split])
        expected = classifier.predict_proba(vectorizer.transform(texts[split:]))[:, 1]
        for text, p in zip(texts[split:], expected):
            biggest = max(biggest, abs(models[name].model.probability(text) - float(p)))
            rows += 1
    assert rows == 400
    assert biggest <= PARITY_TOLERANCE

@pytest.mark.parametrize("ngram,sublinear,lowercase", [((1, 2), True, True), ((1, 1), True, False), ((1, 2), False, True)])
def test_t_tru_022_plain_evaluation_matches_with_word_pairs_and_sublinear_tf(tmp_path: Path, ngram: tuple[int, int], sublinear: bool, lowercase: bool) -> None:
    texts, labels = corpus("spam", rows=200)
    texts = [t.upper() if i % 3 == 0 else t for i, t in enumerate(texts)] + ["ÄÖ  café naïve 123 4 x", "free free free prize"]
    labels = labels + [0, 1]
    vectorizer = TfidfVectorizer(ngram_range=ngram, sublinear_tf=sublinear, lowercase=lowercase, max_features=5000)
    classifier = LogisticRegression(C=1.0, random_state=42).fit(vectorizer.fit_transform(texts), labels)
    document = {
        "format_version": 1,
        "kind": "text",
        "name": "spam",
        "vocabulary": {t: int(i) for t, i in vectorizer.vocabulary_.items()},
        "idf": [float(v) for v in vectorizer.idf_],
        "coef": [float(v) for v in classifier.coef_[0]],
        "intercept": float(classifier.intercept_[0]),
        "ngram_range": list(vectorizer.ngram_range),
        "token_pattern": vectorizer.token_pattern,
        "lowercase": lowercase,
        "sublinear_tf": sublinear,
        "thresholds": {"flag": 0.5, "block": 0.9},
        "training": {"dataset_files": ["spam.csv"], "train_size": len(texts), "test_size": 0, "seed": 42},
    }
    path = tmp_path / "spam.json"
    path.write_text(json.dumps(document), encoding="utf-8")
    plain = load_model(path).model
    probe = texts + ["", "!!! ???", "totally unseen words only"]
    expected = classifier.predict_proba(vectorizer.transform(probe))[:, 1]
    assert max(abs(plain.probability(t) - float(p)) for t, p in zip(probe, expected)) <= PARITY_TOLERANCE
