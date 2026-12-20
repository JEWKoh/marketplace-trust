"""F-TRU-08: JSON models, validation at start, plain evaluation against scikit-learn (K-5.3.1)."""
import json
import shutil
from pathlib import Path
from typing import Any

import pytest
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression

from model_fixtures import MODEL_NAMES, corpus
from src.domain.model_file import MAX_MODEL_BYTES, ModelFileError, load_model, load_models

PARITY_TOLERANCE = 0.000001


@pytest.fixture
def copy_dir(fixture_model_dir: Path, tmp_path: Path) -> Path:
    target = tmp_path / "models"
    shutil.copytree(fixture_model_dir, target)
    return target


def rewrite(path: Path, change: Any) -> None:
    document = json.loads(path.read_text(encoding="utf-8"))
    change(document)
    path.write_text(json.dumps(document), encoding="utf-8")


def test_t_tru_020_the_four_fixture_models_load(fixture_model_dir: Path) -> None:
    models = load_models(fixture_model_dir)
    assert sorted(models) == sorted(MODEL_NAMES)
    assert all(m.format_version == 1 and len(m.sha256) == 64 for m in models.values())


def test_t_tru_020_a_missing_model_file_stops_the_start(copy_dir: Path) -> None:
    (copy_dir / "spam.json").unlink()
    with pytest.raises(ModelFileError, match="spam"):
        load_models(copy_dir)


@pytest.mark.parametrize("field", ["format_version", "kind", "vocabulary", "idf", "coef", "intercept", "ngram_range", "token_pattern", "thresholds", "training"])
def test_t_tru_020_a_model_file_with_a_missing_field_is_refused(copy_dir: Path, field: str) -> None:
    rewrite(copy_dir / "toxicity.json", lambda d: d.pop(field))
    with pytest.raises(ModelFileError):
        load_model(copy_dir / "toxicity.json")


@pytest.mark.parametrize(
    "change",
    [
        lambda d: d.update(extra_field=1),
        lambda d: d.update(format_version=2),
        lambda d: d.update(kind="fraud"),
        lambda d: d.update(name="spam"),
        lambda d: d["idf"].pop(),
        lambda d: d["coef"].append(0.5),
        lambda d: d["vocabulary"].update(zzz=999999),
        lambda d: d.update(intercept="high"),
        lambda d: d.update(token_pattern=r"(a+)+$"),
        lambda d: d.update(ngram_range=[1, 5]),
        lambda d: d.update(thresholds={"flag": 0.1, "block": 0.2}),
        lambda d: d["coef"].__setitem__(0, 1e999),
    ],
)
def test_t_tru_020_an_invalid_model_file_is_refused(copy_dir: Path, change: Any) -> None:
    rewrite(copy_dir / "injection.json", change)
    with pytest.raises(ModelFileError):
        load_model(copy_dir / "injection.json")


def test_t_tru_020_a_file_that_is_not_json_is_refused(copy_dir: Path) -> None:
    (copy_dir / "sentiment.json").write_text("not json at all", encoding="utf-8")
    with pytest.raises(ModelFileError):
        load_model(copy_dir / "sentiment.json")


def test_t_tru_020_a_file_over_5_mb_is_refused(copy_dir: Path) -> None:
    path = copy_dir / "spam.json"
    path.write_bytes(b" " * (MAX_MODEL_BYTES + 1))
    with pytest.raises(ModelFileError, match="5 MB"):
        load_model(path)
    assert MAX_MODEL_BYTES == 5 * 1024 * 1024


def test_t_tru_021_a_non_json_model_file_is_never_loaded(copy_dir: Path) -> None:
    pickled = copy_dir / "injection.pkl"
    pickled.write_bytes(b"\x80\x04cposix\nsystem\n")
    with pytest.raises(ModelFileError):
        load_model(pickled)
    (copy_dir / "injection.json").unlink()
    with pytest.raises(ModelFileError):  # the .pkl next to it is not a substitute
        load_models(copy_dir)


def test_t_tru_020_the_service_does_not_start_without_valid_models(env: dict[str, str], tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    from src.main import main

    served: list[object] = []
    broken = {**env, "MODEL_DIR": str(tmp_path)}
    assert main(broken, serve=lambda app, host, port: served.append(app)) == 1
    assert served == []
    assert "injection" in capsys.readouterr().err


def test_t_tru_022_plain_evaluation_matches_scikit_learn_on_every_test_row(fixture_model_dir: Path) -> None:
    models = load_models(fixture_model_dir)
    biggest = 0.0
    rows = 0
    for name in MODEL_NAMES:
        texts, labels = corpus(name)
        split = len(texts) * 3 // 4
        vectorizer = TfidfVectorizer(max_features=20000)
        classifier = LogisticRegression(random_state=42).fit(vectorizer.fit_transform(texts[:split]), labels[:split])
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
