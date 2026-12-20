"""Builds and writes metrics.json. A model that does not beat its baseline keeps its entry, marked negative."""
import json
from collections.abc import Sequence
from pathlib import Path
from typing import Any

from training.evaluate import precision_recall_f1

SEED = 42


def build_entry(
    name: str,
    y_true: Sequence[int],
    y_pred: Sequence[int],
    baseline_pred: Sequence[int],
    train_size: int,
    dataset_files: Sequence[str],
) -> dict[str, Any]:
    metrics = precision_recall_f1(y_true, y_pred)
    baseline = precision_recall_f1(y_true, baseline_pred)
    beats = metrics["f1"] > baseline["f1"]
    return {
        "name": name,
        "dataset_files": list(dataset_files),
        "train_size": train_size,
        "test_size": len(y_true),
        "metrics": metrics,
        "baseline": baseline,
        "beats_baseline": beats,
        "negative": not beats,
    }


def build_report(entries: Sequence[dict[str, Any]]) -> dict[str, Any]:
    return {"seed": SEED, "models": list(entries)}


def write_metrics(report: dict[str, Any], path: Path) -> Path:
    path = Path(path)
    path.write_text(json.dumps(report, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return path
