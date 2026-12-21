"""F-TRU-13 R4 and R5: the fraud model is a depth-limited decision tree chosen on the validation split (D-93, K-8.7.4).

Implementation contract for K-8.7.5 (`training.fraud_model`):
- `MIN_SAMPLES_LEAF` (50), `DEPTHS` (2, 3, 4, 5, 6), `train_fraud_model(rows, seed)` as before returning `(document, report)`.
- `document` is the fraud.json of format 2 (see test_fraud_model_file.py). `report["model"]` is
  `{type: "decision_tree", max_depth, min_samples_leaf, depth_search: [{max_depth, chosen_threshold, validation_cost}] * 5}`.
- The depth is the one with the lowest validation cost at its own best threshold. A tie goes to the smaller depth.
- `export_nodes(classifier)` turns a fitted scikit-learn tree into the list of nodes of the file, and
  `build_document(nodes, flag_threshold, train_size, test_size, seed)` wraps them into the fraud.json document.
- The rows of the test split take no part in any choice: the document does not change when only their features change.
"""
import copy
import importlib
import json
from pathlib import Path
from types import ModuleType
from typing import Any

import pytest

from model_fixtures import FRAUD_FEATURES, depth_of, walk_leaf

TRUST = Path(__file__).resolve().parents[2]
REPO = TRUST.parent


def load(module: str) -> ModuleType:
    return importlib.import_module(module)


@pytest.fixture(scope="module")
def orders() -> list[dict[str, int]]:
    return load("training.synthetic_orders").generate_orders(42, 200000)  # type: ignore[no-any-return]


@pytest.fixture(scope="module")
def trained(orders: list[dict[str, int]]) -> tuple[dict[str, Any], dict[str, Any]]:
    return load("training.fraud_model").train_fraud_model(orders, 42)  # type: ignore[no-any-return]


def indexes(orders: list[dict[str, int]]) -> tuple[Any, Any, Any]:
    import numpy as np

    return load("training.fraud_model")._split(np.array([row["is_fraud"] for row in orders]), 42)


def test_t_tru_036_the_report_names_the_tree_and_lists_every_depth(trained: tuple[dict[str, Any], dict[str, Any]]) -> None:
    _, report = trained
    model = report["model"]
    assert model["type"] == "decision_tree"
    assert model["min_samples_leaf"] == 50 and load("training.fraud_model").MIN_SAMPLES_LEAF == 50
    assert [row["max_depth"] for row in model["depth_search"]] == [2, 3, 4, 5, 6]
    assert tuple(load("training.fraud_model").DEPTHS) == (2, 3, 4, 5, 6)
    for row in model["depth_search"]:
        assert set(row) == {"max_depth", "chosen_threshold", "validation_cost"}
        assert row["chosen_threshold"] in load("training.fraud_model").THRESHOLDS


def test_t_tru_036_the_stored_depth_has_the_lowest_validation_cost_and_a_tie_goes_to_the_smaller_depth(trained: tuple[dict[str, Any], dict[str, Any]]) -> None:
    _, report = trained
    search = report["model"]["depth_search"]
    best = min(search, key=lambda row: (row["validation_cost"], row["max_depth"]))
    assert report["model"]["max_depth"] == best["max_depth"]
    # the cost table and the stored flag threshold are those of the chosen depth, built on the validation split
    assert min(row["total_cost"] for row in report["cost_table"]) == best["validation_cost"]
    assert report["chosen_threshold"] == best["chosen_threshold"]


def row(depth: int, cost: int) -> dict[str, float | int]:
    return {"max_depth": depth, "chosen_threshold": 0.1, "validation_cost": cost}


def test_t_tru_036_the_depth_with_the_lowest_validation_cost_is_chosen() -> None:
    model = load("training.fraud_model")
    search = [row(2, 500), row(3, 450), row(4, 300), row(5, 450), row(6, 600)]
    assert model.choose_depth(search)["max_depth"] == 4
    assert model.choose_depth(list(reversed(search)))["max_depth"] == 4


def test_t_tru_036_a_tie_in_validation_cost_goes_to_the_smaller_depth() -> None:
    model = load("training.fraud_model")
    search = [row(2, 500), row(3, 400), row(4, 400), row(5, 450), row(6, 400)]
    assert model.choose_depth(search)["max_depth"] == 3
    assert model.choose_depth(list(reversed(search)))["max_depth"] == 3


def test_t_tru_036_the_validation_cost_is_recomputed_from_the_file_on_the_validation_rows(orders: list[dict[str, int]], trained: tuple[dict[str, Any], dict[str, Any]]) -> None:
    document, report = trained
    _, validation, _ = indexes(orders)
    threshold = document["thresholds"]["flag"]
    cost = 0
    for i in validation:
        held = document["nodes"][walk_leaf(document["nodes"], orders[i])]["probability"] >= threshold
        cost += 5 if held and orders[i]["is_fraud"] == 0 else 50 if (not held and orders[i]["is_fraud"] == 1) else 0
    assert cost == report["model"]["depth_search"][report["model"]["max_depth"] - 2]["validation_cost"]


def test_t_tru_036_the_test_rows_play_no_part_in_the_choice(orders: list[dict[str, int]], trained: tuple[dict[str, Any], dict[str, Any]]) -> None:
    """Replace the features of every test row by one fixed order. The labels stay, so the split is the same."""
    document, report = trained
    _, _, test = indexes(orders)
    changed = copy.deepcopy(orders)
    for i in test:
        changed[i] = {**{name: 0 for name in FRAUD_FEATURES}, "item_count": 1, "max_quantity": 1, "is_fraud": orders[i]["is_fraud"]}
    other_document, other_report = load("training.fraud_model").train_fraud_model(changed, 42)
    assert other_document == document
    for key in ("model", "cost_table", "chosen_threshold", "split", "fraud_share"):
        assert other_report[key] == report[key], key
    assert other_report["test"] != report["test"]  # the test result does depend on the test rows


def test_t_tru_036_every_leaf_holds_at_least_50_training_rows_and_the_depth_is_within_the_limit(orders: list[dict[str, int]], trained: tuple[dict[str, Any], dict[str, Any]]) -> None:
    document, report = trained
    train, _, _ = indexes(orders)
    nodes = document["nodes"]
    counts: dict[int, list[int]] = {}
    for i in train:
        counts.setdefault(walk_leaf(nodes, orders[i]), []).append(orders[i]["is_fraud"])
    leaves = [i for i, node in enumerate(nodes) if "probability" in node]
    assert sorted(counts) == leaves  # every leaf is reached by training rows
    assert all(len(rows) >= 50 for rows in counts.values())
    for leaf, rows in counts.items():  # the leaf value is the fraud share of its training rows
        assert nodes[leaf]["probability"] == pytest.approx(sum(rows) / len(rows), abs=1e-12)
    assert 1 <= depth_of(nodes) <= report["model"]["max_depth"] <= 6


def test_t_tru_036_the_document_is_a_plain_json_tree_with_the_stored_threshold(trained: tuple[dict[str, Any], dict[str, Any]]) -> None:
    document, report = trained
    assert {k: document[k] for k in ("format_version", "kind", "name", "model_type")} == {"format_version": 2, "kind": "fraud", "name": "fraud", "model_type": "decision_tree"}
    assert document["feature_names"] == FRAUD_FEATURES
    assert document["thresholds"] == {"flag": report["chosen_threshold"], "block": 0.9}
    assert set(document) == {"format_version", "kind", "name", "model_type", "feature_names", "nodes", "thresholds", "training"}
    json.dumps(document, allow_nan=False)  # numbers only, all finite
    for node in document["nodes"]:
        assert set(node) in ({"probability"}, {"feature", "threshold", "left", "right"})


def test_t_tru_036_the_balanced_variant_uses_the_chosen_depth_and_stays_a_comparison(trained: tuple[dict[str, Any], dict[str, Any]]) -> None:
    document, report = trained
    variant = report["balanced_variant"]
    assert variant["class_weight"] == "balanced" and len(variant["cost_table"]) == 19
    assert document["thresholds"]["flag"] == report["chosen_threshold"]  # the stored model is not the balanced one


def test_t_tru_037_a_score_is_a_leaf_value_so_it_is_never_above_the_largest_leaf(orders: list[dict[str, int]], trained: tuple[dict[str, Any], dict[str, Any]]) -> None:
    document, _ = trained
    leaves = [node["probability"] for node in document["nodes"] if "probability" in node]
    assert all(0 <= p <= 1 for p in leaves)
    extremes = [
        {"order_total_cents": 100000000, "item_count": 10, "max_quantity": 10, "account_age_days": 0, "orders_last_24h": 1000, "hour_utc": 3, "country_changed": 1},
        {"order_total_cents": 9900000, "item_count": 10, "max_quantity": 10, "account_age_days": 0, "orders_last_24h": 6, "hour_utc": 3, "country_changed": 1},
        {"order_total_cents": 0, "item_count": 1, "max_quantity": 1, "account_age_days": 36500, "orders_last_24h": 0, "hour_utc": 23, "country_changed": 0},
    ]
    for row in [*extremes, *orders[:2000]]:
        assert document["nodes"][walk_leaf(document["nodes"], row)]["probability"] <= max(leaves)


def test_t_tru_030_training_twice_gives_the_same_tree(orders: list[dict[str, int]], trained: tuple[dict[str, Any], dict[str, Any]]) -> None:
    assert load("training.fraud_model").train_fraud_model(orders, 42) == trained


def test_t_tru_036_the_committed_files_are_the_current_result_of_the_training_code(trained: tuple[dict[str, Any], dict[str, Any]]) -> None:
    """trust/models/fraud.json and the fraud key of docs/proof/metrics.json are what `python -m training.fraud_pipeline` writes."""
    document, report = trained
    assert json.loads((TRUST / "models" / "fraud.json").read_text(encoding="utf-8")) == document
    assert json.loads((REPO / "docs" / "proof" / "metrics.json").read_text(encoding="utf-8"))["fraud"] == report


def test_t_tru_036_the_committed_metrics_validate_against_the_contract() -> None:
    from trust_models import MetricsReport

    metrics = json.loads((REPO / "docs" / "proof" / "metrics.json").read_text(encoding="utf-8"))
    parsed = MetricsReport.model_validate(metrics)
    assert parsed.fraud is not None and parsed.fraud.model.type == "decision_tree"
