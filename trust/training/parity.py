"""F-TRU-08 in the training run: the plain evaluation of an exported model file matches scikit-learn on every test row.

For each text model, the probability of every row of its test split is computed with the fitted scikit-learn model
(in memory) and with the plain evaluator that loads the exported JSON file (`src.domain.model_file`, the code the
service uses). The largest absolute difference must be at or below the tolerance (SPEC.md section 4: 0.000001).
This step only reads the model files. It writes parity.json and nothing else.
"""
import json
from collections.abc import Sequence
from pathlib import Path
from typing import Any

from src.domain.model_file import load_model

PARITY_TOLERANCE = 0.000001


class ParityError(Exception):
    """At least one model is above the tolerance. `results` holds the entries of all models."""

    def __init__(self, results: Sequence[dict[str, Any]]):
        self.results = list(results)
        failed = [
            f"{r['model']}: largest difference {r['max_abs_diff']:.12f} is above the tolerance {r['tolerance']:.6f} on {r['rows']} rows"
            for r in self.results
            if not r["passed"]
        ]
        super().__init__("parity failed for " + "; ".join(failed))


def check_model(
    name: str,
    expected: Sequence[float],
    test_texts: Sequence[str],
    model_path: Path,
    tolerance: float = PARITY_TOLERANCE,
) -> dict[str, Any]:
    """Compares the scikit-learn probabilities `expected` with the plain evaluation of the file at `model_path`."""
    if len(expected) != len(test_texts):
        raise ValueError(f"{name}: {len(expected)} probabilities for {len(test_texts)} test texts")
    plain = load_model(model_path).model
    largest = max((abs(plain.probability(text) - float(p)) for text, p in zip(test_texts, expected)), default=0.0)
    return {
        "model": name,
        "rows": len(test_texts),
        "max_abs_diff": float(largest),
        "tolerance": tolerance,
        "passed": bool(largest <= tolerance),
    }


def build_report(results: Sequence[dict[str, Any]], tolerance: float = PARITY_TOLERANCE) -> dict[str, Any]:
    return {"tolerance": tolerance, "passed": all(r["passed"] for r in results), "models": list(results)}


def write_parity(results: Sequence[dict[str, Any]], path: Path) -> Path:
    path = Path(path)
    path.write_text(json.dumps(build_report(results), indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return path


def format_line(result: dict[str, Any]) -> str:
    return (
        f"parity {result['model']}: rows {result['rows']}, "
        f"largest difference {result['max_abs_diff']:.12f}, {'pass' if result['passed'] else 'FAIL'}"
    )
