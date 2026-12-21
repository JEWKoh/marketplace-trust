"""F-TRU-08 R3: the plain scoring function of the fraud tree equals scikit-learn on every test row, within 0.000001 (D-93, K-8.7.4).

The same rule as for the text models (test_parity.py). The scikit-learn tree is fitted here, in the test, so the check reads
the exporter, the JSON file, the loader and the plain function together. Nothing about the service is imported but the loader.
"""
from pathlib import Path
from typing import Any

import numpy as np
import pytest
from sklearn.tree import DecisionTreeClassifier

from src.domain.model_file import load_fraud_model

PARITY_TOLERANCE = 0.000001
FEATURES = ["order_total_cents", "item_count", "max_quantity", "account_age_days", "orders_last_24h", "hour_utc", "country_changed"]


@pytest.fixture(scope="module")
def data() -> dict[str, Any]:
    from training.fraud_model import _split
    from training.synthetic_orders import generate_orders

    rows = generate_orders(42, 200000)
    x = np.array([[row[name] for name in FEATURES] for row in rows], dtype=float)
    y = np.array([row["is_fraud"] for row in rows])
    train, validation, test = _split(y, 42)
    assert (len(train), len(validation), len(test)) == (120000, 40000, 40000)
    return {"rows": rows, "x": x, "y": y, "train": train, "test": test}


def largest_difference(plain: Any, classifier: DecisionTreeClassifier, data: dict[str, Any]) -> tuple[float, int]:
    test = data["test"]
    expected = classifier.predict_proba(data["x"][test])[:, 1]
    biggest = max(abs(plain.probability(data["rows"][i]) - float(p)) for i, p in zip(test, expected))
    return biggest, len(test)


@pytest.mark.parametrize("depth", [2, 3, 4, 5, 6])
def test_t_tru_022_the_fraud_tree_matches_scikit_learn_on_every_one_of_the_40000_test_rows(tmp_path: Path, data: dict[str, Any], depth: int) -> None:
    from training.fraud_model import build_document, export_nodes
    from training.text_model import write_model

    train = data["train"]
    classifier = DecisionTreeClassifier(max_depth=depth, min_samples_leaf=50, random_state=42).fit(data["x"][train], data["y"][train])
    path = write_model(build_document(export_nodes(classifier), 0.05, 120000, 40000, 42), tmp_path / "fraud.json")
    plain = load_fraud_model(path).model
    biggest, rows = largest_difference(plain, classifier, data)
    assert rows == 40000
    assert biggest <= PARITY_TOLERANCE


def test_t_tru_022_the_model_the_service_loads_matches_scikit_learn_on_every_one_of_the_40000_test_rows(fixture_model_dir: Path, data: dict[str, Any]) -> None:
    from training.fraud_model import train_fraud_model

    _, report = train_fraud_model(data["rows"], 42)
    train = data["train"]
    classifier = DecisionTreeClassifier(max_depth=report["model"]["max_depth"], min_samples_leaf=50, random_state=42).fit(data["x"][train], data["y"][train])
    biggest, rows = largest_difference(load_fraud_model(fixture_model_dir / "fraud.json").model, classifier, data)
    assert rows == 40000
    assert biggest <= PARITY_TOLERANCE
    assert report["parity"]["rows"] == 40000 and report["parity"]["passed"] is True
    assert report["parity"]["tolerance"] == PARITY_TOLERANCE and report["parity"]["max_abs_diff"] <= PARITY_TOLERANCE
