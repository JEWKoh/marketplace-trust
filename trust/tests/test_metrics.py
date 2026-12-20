"""F-TRU-10 and NF-ML-01: the training pipeline writes metrics.json with a baseline for every model.

Implementation contract that K-5.2.2 must meet (design.md section 2.5):
- `training.pipeline.run_pipeline(data_dir, out_dir, seed=42) -> Path` reads `<model>.csv` (columns text,
  label,split with split train or test; label 0 or 1) for injection, toxicity, spam and sentiment, trains
  with the seed, and writes `<out_dir>/metrics.json`. It returns the path.
- `training.make_metrics.build_entry(name, y_true, y_pred, baseline_pred, train_size, dataset_files)` returns
  one entry dict (positive class is label 1). `build_report(entries)` returns {"seed": 42, "models": [...]}.
- `training.evaluate.baseline_predictions(n)` is the trivial baseline: predict the positive class for all rows.
"""
import importlib
import json
from pathlib import Path
from types import ModuleType

import pytest
from pydantic import ValidationError

from trust_models import MetricsReport

MODEL_NAMES = ["injection", "toxicity", "spam", "sentiment"]


def load(module: str) -> ModuleType:
    return importlib.import_module(module)


def write_fixture(data_dir: Path, name: str, rows: int = 40) -> None:
    """A small separable data set: label 1 texts use one word group, label 0 texts another."""
    lines = ["text,label,split"]
    for i in range(rows):
        label = i % 2
        words = "prize winner free claim cash" if label else "meeting tomorrow notes lunch report"
        split = "test" if i % 4 in (2, 3) else "train"
        lines.append(f"{words} {name} item{i},{label},{split}")
    (data_dir / f"{name}.csv").write_text("\n".join(lines) + "\n", encoding="utf-8")


@pytest.fixture
def report(tmp_path: Path) -> dict[str, object]:
    data_dir = tmp_path / "data"
    data_dir.mkdir()
    for name in MODEL_NAMES:
        write_fixture(data_dir, name)
    out_dir = tmp_path / "out"
    out_dir.mkdir()
    path = load("training.pipeline").run_pipeline(data_dir, out_dir, seed=42)
    assert path == out_dir / "metrics.json"
    return json.loads(path.read_text(encoding="utf-8"))


def test_t_tru_025_pipeline_writes_metrics_that_validate(report: dict[str, object]) -> None:
    MetricsReport.model_validate(report)
    assert report["seed"] == 42
    assert [m["name"] for m in report["models"]] == MODEL_NAMES  # type: ignore[index]


def test_t_tru_025_pipeline_records_sizes_and_file_names(report: dict[str, object]) -> None:
    for entry in report["models"]:  # type: ignore[attr-defined]
        assert entry["dataset_files"] == [f"{entry['name']}.csv"]
        assert entry["train_size"] == 20
        assert entry["test_size"] == 20


def test_t_tru_025_same_seed_gives_same_metrics(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    data_dir.mkdir()
    for name in MODEL_NAMES:
        write_fixture(data_dir, name)
    run = load("training.pipeline").run_pipeline
    first = run(data_dir, _dir(tmp_path, "a"), seed=42).read_text(encoding="utf-8")
    second = run(data_dir, _dir(tmp_path, "b"), seed=42).read_text(encoding="utf-8")
    assert first == second


def _dir(root: Path, name: str) -> Path:
    path = root / name
    path.mkdir()
    return path


def test_t_tru_026_baseline_fields_are_present() -> None:
    entry = load("training.make_metrics").build_entry(
        name="spam",
        y_true=[1, 0, 1, 0],
        y_pred=[1, 0, 1, 1],
        baseline_pred=load("training.evaluate").baseline_predictions(4),
        train_size=16,
        dataset_files=["spam.csv"],
    )
    assert set(entry["baseline"]) == {"precision", "recall", "f1"}
    assert entry["baseline"] == {"precision": 0.5, "recall": 1.0, "f1": 0.6667}
    assert entry["metrics"] == {"precision": 0.6667, "recall": 1.0, "f1": 0.8}
    assert entry["test_size"] == 4
    assert entry["train_size"] == 16


def test_t_tru_027_model_below_baseline_keeps_its_entry() -> None:
    make_metrics = load("training.make_metrics")
    good = make_metrics.build_entry("spam", [1, 0, 1, 0], [1, 0, 1, 0], [1, 1, 1, 1], 16, ["spam.csv"])
    bad = make_metrics.build_entry("toxicity", [1, 0, 1, 0], [0, 1, 0, 0], [1, 1, 1, 1], 16, ["toxicity.csv"])
    assert good["beats_baseline"] is True
    assert good["negative"] is False
    assert bad["beats_baseline"] is False
    assert bad["negative"] is True
    report = make_metrics.build_report([good, bad])
    assert [m["name"] for m in report["models"]] == ["spam", "toxicity"]
    assert report["models"][1]["metrics"]["f1"] < report["models"][1]["baseline"]["f1"]
    MetricsReport.model_validate(report)


def test_t_tru_027_written_file_is_not_changed_for_a_negative_model(tmp_path: Path) -> None:
    make_metrics = load("training.make_metrics")
    bad = make_metrics.build_entry("toxicity", [1, 0, 1, 0], [0, 1, 0, 0], [1, 1, 1, 1], 16, ["toxicity.csv"])
    path = make_metrics.write_metrics(make_metrics.build_report([bad]), tmp_path / "metrics.json")
    stored = json.loads(Path(path).read_text(encoding="utf-8"))
    assert stored["models"][0] == bad


def test_t_ml_001_every_model_has_metrics_and_a_baseline(report: dict[str, object]) -> None:
    models = report["models"]
    assert len(models) == len(MODEL_NAMES)  # type: ignore[arg-type]
    for entry in models:  # type: ignore[attr-defined]
        for key in ("metrics", "baseline"):
            assert set(entry[key]) == {"precision", "recall", "f1"}


def test_t_ml_001_an_entry_without_a_baseline_is_rejected(report: dict[str, object]) -> None:
    broken = json.loads(json.dumps(report))
    del broken["models"][0]["baseline"]
    with pytest.raises(ValidationError):
        MetricsReport.model_validate(broken)
