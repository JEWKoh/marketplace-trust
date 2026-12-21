"""The fraud model: a depth-limited decision tree on 7 numeric features, the cost table and the cost-based threshold (F-TRU-13, D-17, D-93).

Class imbalance (3 percent fraud) is handled by a stratified 60, 20, 20 split without resampling, probabilities that are
left as the model gives them, and a decision threshold moved by cost on the validation split. The depth (2 to 6, at least
50 training rows per leaf) is chosen by the lowest validation cost. The test split is only read at the end, to report. A
balanced-weight variant is trained for comparison only. The model file holds numbers and text keys only (design.md 2.4).
"""
from collections.abc import Mapping, Sequence
from typing import Any

import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier

from src.domain.evaluator import FraudTree
from training.evaluate import precision_recall_f1
from training.synthetic_orders import FEATURES

FORMAT_VERSION = 2
MODEL_TYPE = "decision_tree"
DEPTHS = (2, 3, 4, 5, 6)  # tried in this order, so a tie in cost goes to the smaller depth
MIN_SAMPLES_LEAF = 50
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


def choose_depth(search: Sequence[Mapping[str, Any]]) -> Mapping[str, Any]:
    """The row with the lowest validation cost. On a tie the smaller depth wins."""
    return min(search, key=lambda row: (row["validation_cost"], row["max_depth"]))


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


def export_nodes(classifier: DecisionTreeClassifier) -> list[dict[str, Any]]:
    """The nodes of a fitted tree as the list of fraud.json: an inner node (feature, threshold, left, right) or a leaf (probability)."""
    if [int(c) for c in classifier.classes_] != [0, 1]:
        raise ValueError("the tree must be fitted on the classes 0 and 1")
    tree = classifier.tree_
    nodes: list[dict[str, Any]] = []
    for index in range(tree.node_count):
        if tree.children_left[index] == -1:
            counts = tree.value[index][0]
            nodes.append({"probability": float(counts[1] / counts.sum())})
        else:
            nodes.append(
                {
                    "feature": int(tree.feature[index]),
                    "threshold": float(tree.threshold[index]),
                    "left": int(tree.children_left[index]),
                    "right": int(tree.children_right[index]),
                }
            )
    return nodes


def build_document(nodes: list[dict[str, Any]], flag_threshold: float, train_size: int, test_size: int, seed: int) -> dict[str, Any]:
    """The fraud.json document around the nodes."""
    return {
        "format_version": FORMAT_VERSION,
        "kind": "fraud",
        "name": "fraud",
        "model_type": MODEL_TYPE,
        "feature_names": list(FEATURES),
        "nodes": nodes,
        "thresholds": {"flag": flag_threshold, "block": BLOCK_THRESHOLD},
        "training": {"dataset_files": [DATASET_FILE], "train_size": train_size, "test_size": test_size, "seed": seed},
    }


def _fit(x: np.ndarray, y: np.ndarray, depth: int, seed: int, class_weight: str | None = None) -> DecisionTreeClassifier:
    return DecisionTreeClassifier(max_depth=depth, min_samples_leaf=MIN_SAMPLES_LEAF, random_state=seed, class_weight=class_weight).fit(x, y)


def select_tree(
    x_train: np.ndarray, y_train: np.ndarray, x_validation: np.ndarray, y_validation: np.ndarray, seed: int
) -> tuple[DecisionTreeClassifier, list[dict[str, float | int]], list[dict[str, float | int]]]:
    """Fits one tree per depth on the training rows and keeps the depth with the lowest validation cost at its best threshold.

    It takes no test rows. Returns the chosen tree, its cost table on the validation rows and one summary row per depth.
    """
    y_val = [int(v) for v in y_validation]
    classifiers: dict[int, DecisionTreeClassifier] = {}
    tables: dict[int, list[dict[str, float | int]]] = {}
    search: list[dict[str, float | int]] = []
    for depth in DEPTHS:
        classifiers[depth] = _fit(x_train, y_train, depth, seed)
        tables[depth] = cost_table(y_val, [float(p) for p in classifiers[depth].predict_proba(x_validation)[:, 1]])
        best = choose_threshold(tables[depth])
        search.append({"max_depth": depth, "chosen_threshold": float(best["threshold"]), "validation_cost": int(best["total_cost"])})
    depth = int(choose_depth(search)["max_depth"])
    return classifiers[depth], tables[depth], search


def train_fraud_model(rows: Sequence[Mapping[str, int]], seed: int = 42) -> tuple[dict[str, Any], dict[str, Any]]:
    """Returns the model document (fraud.json) and the `fraud` part of metrics.json."""
    x = _matrix(rows)
    y = np.array([row["is_fraud"] for row in rows], dtype=int)
    train, validation, test = _split(y, seed)
    classifier, table, search = select_tree(x[train], y[train], x[validation], y[validation], seed)
    depth = int(classifier.get_params()["max_depth"])
    chosen = float(choose_threshold(table)["threshold"])

    # Everything below this line may read the test rows, but nothing above or below changes the model or the threshold.
    balanced = _fit(x[train], y[train], depth, seed, class_weight="balanced")
    y_validation, y_test = [int(v) for v in y[validation]], [int(v) for v in y[test]]
    balanced_table = cost_table(y_validation, [float(p) for p in balanced.predict_proba(x[validation])[:, 1]])
    balanced_chosen = float(choose_threshold(balanced_table)["threshold"])

    document = build_document(export_nodes(classifier), chosen, len(train), len(test), seed)

    # The plain function the service runs must give scikit-learn's probability on every test row (F-TRU-08).
    plain = FraudTree(document["feature_names"], document["nodes"])
    expected = [float(p) for p in classifier.predict_proba(x[test])[:, 1]]
    largest = max(abs(plain.probability({n: int(x[i][k]) for k, n in enumerate(FEATURES)}) - p) for i, p in zip(test, expected))

    shares = {name: float(y[part].mean()) for name, part in (("train", train), ("validation", validation), ("test", test))}
    report: dict[str, Any] = {
        "seed": seed,
        "rows": len(rows),
        "fraud_rate": float(y.mean()),
        "split": {"train": len(train), "validation": len(validation), "test": len(test)},
        "fraud_share": shares,
        "costs": {"missed_fraud": COST_MISSED_FRAUD, "held_genuine": COST_HELD_GENUINE},
        "model": {"type": MODEL_TYPE, "max_depth": depth, "min_samples_leaf": MIN_SAMPLES_LEAF, "depth_search": search},
        "cost_table": table,
        "chosen_threshold": chosen,
        "block_threshold": BLOCK_THRESHOLD,
        "test": _test_report(y_test, expected, chosen),
        "balanced_variant": {
            "class_weight": "balanced",
            "cost_table": balanced_table,
            "chosen_threshold": balanced_chosen,
            "test": _test_report(y_test, [float(p) for p in balanced.predict_proba(x[test])[:, 1]], balanced_chosen),
        },
        "parity": {"rows": len(test), "max_abs_diff": float(largest), "tolerance": PARITY_TOLERANCE, "passed": bool(largest <= PARITY_TOLERANCE)},
    }
    return document, report
