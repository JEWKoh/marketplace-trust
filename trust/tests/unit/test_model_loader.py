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


def test_t_tru_021_valid_json_in_a_file_with_another_suffix_is_never_loaded(copy_dir: Path) -> None:
    for suffix in (".pkl", ".joblib", ".txt", ""):
        renamed = copy_dir / f"injection{suffix}"
        renamed.write_bytes((copy_dir / "injection.json").read_bytes())
        with pytest.raises(ModelFileError, match="only .json"):
            load_model(renamed)
