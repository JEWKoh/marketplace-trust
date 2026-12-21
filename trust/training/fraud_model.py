"""The fraud model: logistic regression on 7 numeric features, the cost table and the cost-based threshold (F-TRU-13, D-17).

Class imbalance (3 percent fraud) is handled by a stratified 60, 20, 20 split without resampling, probabilities that are
left as the model gives them, and a decision threshold moved by cost on the validation split. A balanced-weight variant
is trained for comparison only. The model file holds numbers and text keys only (design.md 2.4).
"""
from collections.abc import Mapping, Sequence
from typing import Any

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

from src.domain.evaluator import FraudModel
from training.evaluate import precision_recall_f1
from training.synthetic_orders import FEATURES

FORMAT_VERSION = 1
COST_MISSED_FRAUD = 50  # units, assumed by this demo (D-17)
COST_HELD_GENUINE = 5
THRESHOLDS = [round(0.05 * step, 2) for step in range(1, 20)]  # 0.05 to 0.95
BLOCK_THRESHOLD = 0.9
PARITY_TOLERANCE = 0.000001
DATASET_FILE = "synthetic-orders-seed-42"


def cost_table(y_true: Sequence[int], probabilities: Sequence[float]) -> list[dict[str, float | int]]:
    """One row per threshold. An order is held when its probability is at or above the threshold."""
    if len(y_true) != len(probabilities):
        raise ValueError("y_true and probabilities must have the same length")
    table: list[dict[str, float | int]] = []
    for threshold in THRESHOLDS:
        held = [p >= threshold for p in probabilities]
        false_positives = sum(1 for t, h in zip(y_true, held) if t == 0 and h)
        false_negatives = sum(1 for t, h in zip(y_true, held) if t == 1 and not h)
        table.append(
            {
                "threshold": threshold,
                "false_positives": false_positives,
                "false_negatives": false_negatives,
                "total_cost": false_positives * COST_HELD_GENUINE + false_negatives * COST_MISSED_FRAUD,
            }
        )
    return table


def choose_threshold(table: Sequence[Mapping[str, Any]]) -> Mapping[str, Any]:
    """The row with the lowest total cost. On a tie the lower threshold wins."""
    return min(table, key=lambda row: (row["total_cost"], row["threshold"]))


def baseline_costs(y_true: Sequence[int]) -> dict[str, int]:
    """Cost of holding nothing (every fraud is missed) and of holding everything (every genuine order is held)."""
    frauds = sum(1 for t in y_true if t == 1)
    return {
        "hold_nothing": frauds * COST_MISSED_FRAUD,
        "hold_everything": (len(y_true) - frauds) * COST_HELD_GENUINE,
    }


def _matrix(rows: Sequence[Mapping[str, int]]) -> np.ndarray:
    return np.array([[row[name] for name in FEATURES] for row in rows], dtype=float)


def _split(labels: np.ndarray, seed: int) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Stratified 60, 20, 20 split into train, validation and test indexes. No resampling."""
    index = np.arange(len(labels))
    train, rest = train_test_split(index, test_size=0.4, stratify=labels, random_state=seed)
    validation, test = train_test_split(rest, test_size=0.5, stratify=labels[rest], random_state=seed)
    return np.sort(train), np.sort(validation), np.sort(test)


def _test_report(y_test: Sequence[int], probabilities: Sequence[float], threshold: float) -> dict[str, Any]:
    predicted = [1 if p >= threshold else 0 for p in probabilities]
    row = next(r for r in cost_table(y_test, probabilities) if r["threshold"] == threshold)
    return {
        "threshold": threshold,
        "false_positives": row["false_positives"],
        "false_negatives": row["false_negatives"],
        "total_cost": row["total_cost"],
        **precision_recall_f1(y_test, predicted),
        "hold_nothing_cost": baseline_costs(y_test)["hold_nothing"],
        "hold_everything_cost": baseline_costs(y_test)["hold_everything"],
    }


def train_fraud_model(rows: Sequence[Mapping[str, int]], seed: int = 42) -> tuple[dict[str, Any], dict[str, Any]]:
    """Returns the model document (fraud.json) and the `fraud` part of metrics.json."""
    x = _matrix(rows)
    y = np.array([row["is_fraud"] for row in rows], dtype=int)
    train, validation, test = _split(y, seed)
    scaler = StandardScaler().fit(x[train])
    scaled = scaler.transform(x)
    classifier = LogisticRegression(C=1.0, random_state=seed, max_iter=1000).fit(scaled[train], y[train])
    balanced = LogisticRegression(C=1.0, random_state=seed, max_iter=1000, class_weight="balanced").fit(scaled[train], y[train])

    def probabilities(model: LogisticRegression, part: np.ndarray) -> list[float]:
        return [float(p) for p in model.predict_proba(scaled[part])[:, 1]]

    y_validation, y_test = [int(v) for v in y[validation]], [int(v) for v in y[test]]
    table = cost_table(y_validation, probabilities(classifier, validation))
    chosen = float(choose_threshold(table)["threshold"])
    balanced_table = cost_table(y_validation, probabilities(balanced, validation))
    balanced_chosen = float(choose_threshold(balanced_table)["threshold"])

    document: dict[str, Any] = {
        "format_version": FORMAT_VERSION,
        "kind": "fraud",
        "name": "fraud",
        "feature_names": list(FEATURES),
        "mean": [float(v) for v in scaler.mean_],
        "scale": [float(v) for v in scaler.scale_],
        "coef": [float(v) for v in classifier.coef_[0]],
        "intercept": float(classifier.intercept_[0]),
        "thresholds": {"flag": chosen, "block": BLOCK_THRESHOLD},
        "training": {"dataset_files": [DATASET_FILE], "train_size": len(train), "test_size": len(test), "seed": seed},
    }

    # The plain function the service runs must give scikit-learn's probability on every test row (F-TRU-08).
    plain = FraudModel(document["feature_names"], document["mean"], document["scale"], document["coef"], document["intercept"])
    expected = probabilities(classifier, test)
    largest = max(abs(plain.probability({n: int(x[i][k]) for k, n in enumerate(FEATURES)}) - p) for i, p in zip(test, expected))

    shares = {name: float(y[part].mean()) for name, part in (("train", train), ("validation", validation), ("test", test))}
    report: dict[str, Any] = {
        "seed": seed,
        "rows": len(rows),
        "fraud_rate": float(y.mean()),
        "split": {"train": len(train), "validation": len(validation), "test": len(test)},
        "fraud_share": shares,
        "costs": {"missed_fraud": COST_MISSED_FRAUD, "held_genuine": COST_HELD_GENUINE},
        "cost_table": table,
        "chosen_threshold": chosen,
        "block_threshold": BLOCK_THRESHOLD,
        "test": _test_report(y_test, expected, chosen),
        "balanced_variant": {
            "class_weight": "balanced",
            "cost_table": balanced_table,
            "chosen_threshold": balanced_chosen,
            "test": _test_report(y_test, probabilities(balanced, test), balanced_chosen),
        },
        "parity": {"rows": len(test), "max_abs_diff": float(largest), "tolerance": PARITY_TOLERANCE, "passed": bool(largest <= PARITY_TOLERANCE)},
    }
    return document, report
