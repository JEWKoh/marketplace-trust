"""F-TRU-08 in the training run: after every text model is exported, the plain evaluation of the exported JSON
file must match scikit-learn (the fitted model in memory) on every row of that model's test split, within 0.000001.

Implementation contract (SPEC.md section 14, D-74):
- `training.pipeline.run_pipeline(data_dir, out_dir, seed, dataset_files, parity=True)` runs the parity step after the
  four models are exported and the metrics are written. `parity=False` skips it.
- The step writes `<out_dir>/parity.json`: {"tolerance", "passed", "models": [{"model", "rows", "max_abs_diff",
  "tolerance", "passed"}]} and raises `training.parity.ParityError` when any model is above the tolerance.
- `python -m training.run` prints one line per model and exits 1 on a parity failure.
No network is used: the data is generated here.
"""
import json
import re
from pathlib import Path
from typing import Any

import pytest

from model_fixtures import MODEL_NAMES, corpus
from training import pipeline, run

TOLERANCE = 0.000001
TEST_ROWS = 100


def write_corpus(data_dir: Path) -> None:
    """The fixture corpus of every model as <name>.csv: the first 300 rows train, the last 100 rows test."""
    data_dir.mkdir(parents=True, exist_ok=True)
    for name in MODEL_NAMES:
        texts, labels = corpus(name)
        lines = ["text,label,split"]
        for i, (text, label) in enumerate(zip(texts, labels)):
            lines.append(f"{text},{label},{'train' if i < 300 else 'test'}")
        (data_dir / f"{name}.csv").write_text("\n".join(lines) + "\n", encoding="utf-8")


@pytest.fixture
def data_dir(tmp_path: Path) -> Path:
    write_corpus(tmp_path / "data")
    return tmp_path / "data"


def read_parity(out_dir: Path) -> dict[str, Any]:
    return json.loads((out_dir / "parity.json").read_text(encoding="utf-8"))


def alter_largest_coefficient(real_write: Any) -> Any:
    """A write_model that exports a deliberately wrong model: the largest coefficient moves by 0.5."""

    def write(document: dict[str, Any], path: Path) -> Path:
        coef = list(document["coef"])
        biggest = max(range(len(coef)), key=lambda i: abs(coef[i]))
        coef[biggest] += 0.5
        return real_write({**document, "coef": coef}, path)

    return write


def test_t_tru_022_fixture_models_match_scikit_learn_on_every_test_row(data_dir: Path, tmp_path: Path) -> None:
    out_dir = tmp_path / "out"
    pipeline.run_pipeline(data_dir, out_dir, 42)
    report = read_parity(out_dir)
    assert [m["model"] for m in report["models"]] == MODEL_NAMES
    for entry in report["models"]:
        assert entry["rows"] == TEST_ROWS
        assert 0.0 <= entry["max_abs_diff"] <= TOLERANCE
        assert entry["tolerance"] == TOLERANCE
        assert entry["passed"] is True
    assert report["tolerance"] == TOLERANCE
    assert report["passed"] is True


def test_t_tru_022_row_count_is_the_test_size_of_the_exported_file(data_dir: Path, tmp_path: Path) -> None:
    out_dir = tmp_path / "out"
    pipeline.run_pipeline(data_dir, out_dir, 42)
    for entry in read_parity(out_dir)["models"]:
        exported = json.loads((out_dir / "models" / f"{entry['model']}.json").read_text(encoding="utf-8"))
        assert entry["rows"] == exported["training"]["test_size"] == TEST_ROWS


def test_t_tru_022_altered_coefficient_fails_with_a_clear_message(data_dir: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(pipeline, "write_model", alter_largest_coefficient(pipeline.write_model))
    out_dir = tmp_path / "out"
    with pytest.raises(Exception) as caught:
        pipeline.run_pipeline(data_dir, out_dir, 42)
    assert type(caught.value).__name__ == "ParityError"
    message = str(caught.value)
    assert "injection" in message
    assert "above the tolerance 0.000001" in message
    assert re.search(r"largest difference 0\.\d+", message)
    report = read_parity(out_dir)
    assert report["passed"] is False
    assert all(m["passed"] is False and m["max_abs_diff"] > TOLERANCE for m in report["models"])
    assert (out_dir / "metrics.json").exists()


def test_t_tru_022_parity_json_lists_name_rows_difference_tolerance_and_result(data_dir: Path, tmp_path: Path) -> None:
    out_dir = tmp_path / "out"
    pipeline.run_pipeline(data_dir, out_dir, 42)
    report = read_parity(out_dir)
    assert set(report) == {"tolerance", "passed", "models"}
    for entry in report["models"]:
        assert set(entry) == {"model", "rows", "max_abs_diff", "tolerance", "passed"}
        assert isinstance(entry["rows"], int) and isinstance(entry["max_abs_diff"], float)


def test_t_tru_022_parity_step_leaves_metrics_and_model_files_unchanged(data_dir: Path, tmp_path: Path) -> None:
    without, with_step = tmp_path / "without", tmp_path / "with"
    pipeline.run_pipeline(data_dir, without, 42, parity=False)
    pipeline.run_pipeline(data_dir, with_step, 42)
    assert not (without / "parity.json").exists()
    assert (with_step / "parity.json").exists()
    assert (without / "metrics.json").read_bytes() == (with_step / "metrics.json").read_bytes()
    for name in MODEL_NAMES:
        assert (without / "models" / f"{name}.json").read_bytes() == (with_step / "models" / f"{name}.json").read_bytes()


def test_t_tru_022_parity_json_is_the_same_on_a_second_run(data_dir: Path, tmp_path: Path) -> None:
    pipeline.run_pipeline(data_dir, tmp_path / "a", 42)
    pipeline.run_pipeline(data_dir, tmp_path / "b", 42)
    assert (tmp_path / "a" / "parity.json").read_bytes() == (tmp_path / "b" / "parity.json").read_bytes()


# python -m training.run: no download happens, the pipeline reads the generated fixture data.
@pytest.fixture
def offline_run(data_dir: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    real_run = pipeline.run_pipeline
    monkeypatch.setattr(run.checksums, "read_recorded", lambda path: {})
    monkeypatch.setattr(run.checksums, "require_recorded", lambda names, recorded: None)
    monkeypatch.setattr(run.checksums, "verify_file", lambda path, recorded: None)
    monkeypatch.setattr(run.datasets, "download_all", lambda raw_dir: None)
    monkeypatch.setattr(run.datasets, "prepare_all", lambda raw_dir, out: None)
    monkeypatch.setattr(run, "run_pipeline", lambda _data, out_dir, seed, files: real_run(data_dir, out_dir, seed))


def test_t_tru_022_run_exits_zero_and_prints_one_line_per_model(offline_run: None, tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    code = run.main(["--work-dir", str(tmp_path / "work"), "--out-dir", str(tmp_path / "out")])
    assert code == 0
    lines = [line for line in capsys.readouterr().out.splitlines() if line.startswith("parity ")]
    assert len(lines) == 4
    for name, line in zip(MODEL_NAMES, lines):
        assert re.fullmatch(rf"parity {name}: rows {TEST_ROWS}, largest difference \d\.\d{{12}}, pass", line), line


def test_t_tru_022_run_fails_when_a_model_is_above_the_tolerance(
    offline_run: None, tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr(pipeline, "write_model", alter_largest_coefficient(pipeline.write_model))
    code = run.main(["--work-dir", str(tmp_path / "work"), "--out-dir", str(tmp_path / "out")])
    captured = capsys.readouterr()
    assert code == 1
    assert "above the tolerance 0.000001" in captured.err
    lines = [line for line in captured.out.splitlines() if line.startswith("parity ")]
    assert len(lines) == 4 and all(line.endswith("FAIL") for line in lines)
    assert read_parity(tmp_path / "out")["passed"] is False
