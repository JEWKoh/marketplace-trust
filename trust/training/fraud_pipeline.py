"""Generates the synthetic orders, trains the fraud model, writes fraud.json and adds the cost table to metrics.json.

    python -m training.fraud_pipeline --models-dir DIR --metrics FILE

`FILE` is an existing metrics.json (written by the text pipeline). Its `fraud` key is replaced and nothing else in it
changes. Nothing is downloaded: the data is generated here (D-07).
"""
import argparse
import json
import sys
from pathlib import Path
from typing import Any

from training.fraud_model import train_fraud_model
from training.make_metrics import SEED
from training.synthetic_orders import ORDER_COUNT, generate_orders
from training.text_model import write_model


def run_fraud_pipeline(models_dir: Path, metrics_path: Path, seed: int = SEED, count: int = ORDER_COUNT) -> dict[str, Any]:
    """Writes <models_dir>/fraud.json and sets the `fraud` key of the metrics file. Returns the fraud report."""
    if seed != SEED:
        raise ValueError(f"the seed is fixed to {SEED}")
    models_dir, metrics_path = Path(models_dir), Path(metrics_path)
    metrics = json.loads(metrics_path.read_text(encoding="utf-8"))
    document, report = train_fraud_model(generate_orders(seed, count), seed)
    models_dir.mkdir(parents=True, exist_ok=True)
    write_model(document, models_dir / "fraud.json")
    metrics["fraud"] = report
    metrics_path.write_text(json.dumps(metrics, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return report


def parity_result(report: dict[str, Any]) -> dict[str, Any]:
    """The parity entry in the shape of training.parity (model, rows, max_abs_diff, tolerance, passed)."""
    return {"model": "fraud", **report["parity"]}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--models-dir", type=Path, required=True)
    parser.add_argument("--metrics", type=Path, required=True)
    args = parser.parse_args(argv)
    report = run_fraud_pipeline(args.models_dir, args.metrics)
    from training.parity import format_line

    print(format_line(parity_result(report)))
    return 0 if report["parity"]["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
