"""F-TRU-08, F-TRU-13, F-TRU-07: the fraud model file is a decision tree in plain JSON, checked strictly at start (D-93, K-8.7.4).

Implementation contract for K-8.7.5:
- `src.domain.model_file.load_fraud_model(path)` reads `fraud.json` (format_version 2, kind `fraud`, model_type `decision_tree`,
  feature_names, nodes, thresholds, training) and raises `ModelFileError` for anything that is not exactly that.
- A node is either an inner node `{feature, threshold, left, right}` or a leaf `{probability}`. `feature` is an index into
  feature_names, `left` and `right` are indexes into nodes, an order goes left when its value is `<=` the threshold.
- The tree must start at nodes[0], every node must have exactly one parent and be reachable, the depth must not be above
  `FRAUD_MAX_DEPTH` (6), and every leaf probability must be a finite number from 0 to 1.
- The file rules of D-90 stay: only `.json`, at most 5 MB, finite numbers, strict fields (no extra and no missing fields).
"""
import json
from pathlib import Path
from typing import Any

import pytest

from model_fixtures import FRAUD_FEATURES, chain_tree, fraud_document, leaf_tree, small_tree
from src.domain.model_file import MAX_MODEL_BYTES, ModelFileError, load_fraud_model


def write(tmp_path: Path, document: Any, name: str = "fraud.json") -> Path:
    path = tmp_path / name
    path.write_text(json.dumps(document), encoding="utf-8")
    return path


def order(**changes: int) -> dict[str, int]:
    base = {"order_total_cents": 4500, "item_count": 2, "max_quantity": 1, "account_age_days": 120, "orders_last_24h": 0, "hour_utc": 14, "country_changed": 0}
    return {**base, **changes}


def test_t_tru_020_a_small_tree_loads_and_scores_with_less_than_or_equal_going_left(tmp_path: Path) -> None:
    loaded = load_fraud_model(write(tmp_path, fraud_document(small_tree(), flag=0.1)))
    assert loaded.flag_threshold == 0.1 and loaded.block_threshold == 0.9
    assert loaded.model.probability(order(account_age_days=6)) == 0.2
    assert loaded.model.probability(order(account_age_days=7)) == 0.01
    assert loaded.model.probability(order(account_age_days=0)) == 0.2


def test_t_tru_020_a_tree_that_is_one_leaf_loads_and_gives_one_score(tmp_path: Path) -> None:
    loaded = load_fraud_model(write(tmp_path, fraud_document(leaf_tree(0.95), flag=0.2)))
    assert loaded.model.probability(order()) == 0.95
    assert loaded.model.probability(order(order_total_cents=100000000, hour_utc=3)) == 0.95


def test_t_tru_020_a_tree_of_the_largest_depth_loads_and_one_level_deeper_does_not(tmp_path: Path) -> None:
    from src.domain.model_file import FRAUD_MAX_DEPTH

    assert FRAUD_MAX_DEPTH == 6
    load_fraud_model(write(tmp_path, fraud_document(chain_tree(6))))
    with pytest.raises(ModelFileError):
        load_fraud_model(write(tmp_path, fraud_document(chain_tree(7))))


def with_node(index: int, **changes: Any) -> Any:
    def change(document: dict[str, Any]) -> None:
        document["nodes"][index].update(changes)

    return change


def without(index: int, key: str) -> Any:
    return lambda d: d["nodes"][index].pop(key)


def replace_nodes(nodes: list[dict[str, Any]]) -> Any:
    return lambda d: d.update(nodes=nodes)


CYCLE = [
    {"feature": 0, "threshold": 10.5, "left": 1, "right": 2},
    {"feature": 1, "threshold": 1.5, "left": 0, "right": 3},
    {"probability": 0.1},
    {"probability": 0.2},
]
SHARED_CHILDREN = [
    {"feature": 0, "threshold": 10.5, "left": 1, "right": 2},
    {"feature": 1, "threshold": 1.5, "left": 3, "right": 4},
    {"feature": 2, "threshold": 1.5, "left": 3, "right": 4},
    {"probability": 0.1},
    {"probability": 0.2},
]

INVALID_DOCUMENTS = {
    # top level fields
    "no feature_names": lambda d: d.pop("feature_names"),
    "no nodes": lambda d: d.pop("nodes"),
    "no model_type": lambda d: d.pop("model_type"),
    "no thresholds": lambda d: d.pop("thresholds"),
    "no training": lambda d: d.pop("training"),
    "kind text": lambda d: d.update(kind="text"),
    "name spam": lambda d: d.update(name="spam"),
    "extra field": lambda d: d.update(extra_field=1),
    "the old logistic fields": lambda d: d.update(coef=[0.1] * 7, intercept=0.0, mean=[0.0] * 7, scale=[1.0] * 7),
    "format 1 (the old logistic file)": lambda d: d.update(format_version=1),
    "format 3": lambda d: d.update(format_version=3),
    "model type logistic": lambda d: d.update(model_type="logistic_regression"),
    "the seven names once each": lambda d: d.update(feature_names=["order_total_cents"] * 7),
    "other feature names": lambda d: d.update(feature_names=["a", "b", "c", "d", "e", "f", "g"]),
    "six feature names": lambda d: d.update(feature_names=FRAUD_FEATURES[:6]),
    "flag threshold 0": lambda d: d.update(thresholds={"flag": 0.0, "block": 0.9}),
    "flag threshold above block": lambda d: d.update(thresholds={"flag": 0.95, "block": 0.9}),
    "block threshold 0.5": lambda d: d.update(thresholds={"flag": 0.2, "block": 0.5}),
    "no block threshold": lambda d: d.update(thresholds={"flag": 0.2}),
    # the list of nodes
    "no nodes at all": replace_nodes([]),
    "nodes is not a list": lambda d: d.update(nodes="x"),
    "a node that is not an object": replace_nodes([{"feature": 0, "threshold": 1.5, "left": 1, "right": 2}, 0.3, {"probability": 0.1}]),
    "an empty node": replace_nodes([{"feature": 0, "threshold": 1.5, "left": 1, "right": 2}, {}, {"probability": 0.1}]),
    "an extra field on a node": with_node(1, extra=1),
    "a leaf that also has a feature": with_node(1, feature=0),
    "an inner node that also has a probability": with_node(0, probability=0.5),
    # inner nodes
    "a missing left child": without(0, "left"),
    "a missing right child": without(0, "right"),
    "a left child that is null": with_node(0, left=None),
    "a right child that is null": with_node(0, right=None),
    "a left child past the end": with_node(0, left=3),
    "a right child past the end": with_node(0, right=99),
    "a left child of -1": with_node(0, left=-1),
    "a left child that is true": with_node(0, left=True),
    "a left child that is text": with_node(0, left="1"),
    "a left child that is a decimal": with_node(0, left=1.0),
    "a node that is its own child": with_node(0, left=0),
    "two equal children": with_node(0, right=1),
    "a missing feature index": without(0, "feature"),
    "a missing threshold": without(0, "threshold"),
    "a feature index of 7": with_node(0, feature=7),
    "a feature index of -1": with_node(0, feature=-1),
    "a feature index that is true": with_node(0, feature=True),
    "a feature index that is a name": with_node(0, feature="account_age_days"),
    "a threshold that is infinite": lambda d: d["nodes"][0].update(threshold=float("inf")),
    "a threshold that is text": with_node(0, threshold="6.5"),
    "a threshold that is null": with_node(0, threshold=None),
    # leaves
    "a probability below 0": with_node(1, probability=-0.0001),
    "a probability above 1": with_node(1, probability=1.0001),
    "a probability that is infinite": lambda d: d["nodes"][1].update(probability=float("inf")),
    "a probability that is text": with_node(1, probability="0.2"),
    "a probability that is null": with_node(1, probability=None),
    "a probability that is true": with_node(1, probability=True),
    # the shape of the graph
    "a cycle": replace_nodes(CYCLE),
    "a node reached from two parents": replace_nodes(SHARED_CHILDREN),
    "a node that nothing points to": lambda d: d["nodes"].append({"probability": 0.3}),
    "a depth of 7": replace_nodes(chain_tree(7)),
    "a depth of 30": replace_nodes(chain_tree(30)),
}


@pytest.mark.parametrize("name", list(INVALID_DOCUMENTS))
def test_t_tru_020_an_invalid_fraud_file_is_refused(tmp_path: Path, name: str) -> None:
    document = fraud_document(small_tree())
    INVALID_DOCUMENTS[name](document)
    with pytest.raises(ModelFileError) as caught:
        load_fraud_model(write(tmp_path, document))
    assert str(tmp_path) not in str(caught.value)


def test_t_tru_020_the_error_never_holds_file_content(tmp_path: Path) -> None:
    document = fraud_document(small_tree())
    document["nodes"][1]["probability"] = "secret-looking-value-123"
    with pytest.raises(ModelFileError) as caught:
        load_fraud_model(write(tmp_path, document))
    assert "secret-looking-value-123" not in str(caught.value)


@pytest.mark.parametrize("replaced", ["0.01", "6.5"], ids=["a leaf probability", "a threshold"])
@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity", "1e999"])
def test_t_tru_020_a_number_that_is_not_finite_in_the_raw_file_is_refused(tmp_path: Path, literal: str, replaced: str) -> None:
    text = json.dumps(fraud_document(small_tree())).replace(replaced, literal, 1)
    assert literal in text
    path = tmp_path / "fraud.json"
    path.write_text(text, encoding="utf-8")
    with pytest.raises(ModelFileError):
        load_fraud_model(path)


def test_t_tru_020_only_json_files_are_loaded(tmp_path: Path) -> None:
    for name in ("fraud.pkl", "fraud.joblib", "fraud.txt", "fraud"):
        path = write(tmp_path, fraud_document(small_tree()), name)
        with pytest.raises(ModelFileError, match="json"):
            load_fraud_model(path)


def test_t_tru_020_a_file_over_5_mb_is_refused(tmp_path: Path) -> None:
    path = tmp_path / "fraud.json"
    path.write_bytes(b" " * (MAX_MODEL_BYTES + 1))
    with pytest.raises(ModelFileError, match="5 MB"):
        load_fraud_model(path)


def test_t_tru_020_a_file_that_is_not_json_or_is_missing_is_refused(tmp_path: Path) -> None:
    path = tmp_path / "fraud.json"
    path.write_text("not json at all", encoding="utf-8")
    with pytest.raises(ModelFileError):
        load_fraud_model(path)
    with pytest.raises(ModelFileError, match="missing"):
        load_fraud_model(tmp_path / "other" / "fraud.json")


def test_t_tru_020_the_name_must_match_the_file_name(tmp_path: Path) -> None:
    path = write(tmp_path, fraud_document(small_tree()), "fraud-copy.json")
    with pytest.raises(ModelFileError, match="name"):
        load_fraud_model(path)


def test_t_tru_022_an_order_equal_to_a_threshold_goes_left_and_every_feature_index_is_read_by_name(tmp_path: Path) -> None:
    # Reordering feature_names must move the feature a node reads: index 0 is then `hour_utc`.
    names = ["hour_utc", *[n for n in FRAUD_FEATURES if n != "hour_utc"]]
    document = fraud_document([{"feature": 0, "threshold": 5.0, "left": 1, "right": 2}, {"probability": 0.3}, {"probability": 0.02}])
    document["feature_names"] = names
    model = load_fraud_model(write(tmp_path, document)).model
    assert model.probability(order(hour_utc=5)) == 0.3
    assert model.probability(order(hour_utc=6)) == 0.02
    assert model.probability(order(hour_utc=0, account_age_days=1000)) == 0.3
