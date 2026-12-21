"""F-TRU-07, F-TRU-08: the order scoring API on the fraud model (K-8.3.1).

The model is trained by the training code from the seeded synthetic orders (see model_fixtures.build_fraud_model).
Implementation contract for K-8.3.2:
- `POST /v1/orders/score` takes the seven features (contracts OrderScoreRequest), caller `orders` only, and answers
  with OrderScoreResponse: `score`, `decision`, `reason`, `thresholds` (`flag` from the model file, `block` 0.9).
- The decision is flag at or above the stored flag threshold and below 0.9, block at 0.9 or more, otherwise allow.
  The reason is `fraud_cost_threshold` for flag, `fraud_high` for block and `none` for allow.
- `src.domain.model_file.load_fraud_model(path)` loads and validates `fraud.json`; the service does not start
  without it (`ModelFileError`).
Since K-8.7.4 (D-93) the fraud model is a decision tree: the file holds `nodes` instead of coefficients, a score is a leaf
value, and the committed model never reaches the block threshold 0.9. Tests that need a block use a one-leaf tree.
"""
import json
import math
import shutil
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app_helpers import bearer, make_client
from model_fixtures import chain_tree, fraud_document, leaf_tree, walk_leaf
from src.domain.model_file import ModelFileError
from trust_models import OrderScoreResponse

# The risky pattern of the generator: every rule of DATA.md section 6.1 applies.
RISKY = {
    "order_total_cents": 60000,
    "item_count": 3,
    "max_quantity": 5,
    "account_age_days": 2,
    "orders_last_24h": 4,
    "hour_utc": 3,
    "country_changed": 1,
}
TYPICAL = {
    "order_total_cents": 4500,
    "item_count": 2,
    "max_quantity": 1,
    "account_age_days": 120,
    "orders_last_24h": 0,
    "hour_utc": 14,
    "country_changed": 0,
}


@pytest.fixture
def api(env: dict[str, str]) -> tuple[TestClient, dict[str, str], list[str]]:
    client, lines = make_client(env)
    return client, bearer(env, "orders"), lines


def post(api: Any, body: Any) -> Any:
    client, headers, _ = api
    return client.post("/v1/orders/score", json=body, headers=headers)


def stored_threshold(fixture_model_dir: Path) -> float:
    return float(json.loads((fixture_model_dir / "fraud.json").read_text(encoding="utf-8"))["thresholds"]["flag"])


def test_t_tru_017_risky_order_is_flagged_or_blocked(api: Any, fixture_model_dir: Path) -> None:
    response = post(api, RISKY)
    assert response.status_code == 200, response.text
    data = response.json()
    OrderScoreResponse.model_validate(data)
    flag = stored_threshold(fixture_model_dir)
    assert data["decision"] in ("flag", "block")
    assert data["reason"] in ("fraud_cost_threshold", "fraud_high")
    assert data["score"] >= flag
    assert data["thresholds"] == {"flag": flag, "block": 0.9}


def test_t_tru_018_typical_order_is_allowed(api: Any, fixture_model_dir: Path) -> None:
    response = post(api, TYPICAL)
    assert response.status_code == 200, response.text
    data = response.json()
    OrderScoreResponse.model_validate(data)
    assert data["decision"] == "allow" and data["reason"] == "none"
    assert data["score"] < stored_threshold(fixture_model_dir)
    assert 0 <= data["score"] <= 1


@pytest.mark.parametrize("missing", list(TYPICAL))
def test_t_tru_019_a_missing_feature_is_refused(api: Any, missing: str) -> None:
    body = {k: v for k, v in TYPICAL.items() if k != missing}
    response = post(api, body)
    assert response.status_code == 400
    error = response.json()["error"]
    assert error["code"] == "E_VALIDATION" and error["message"] == "The request is not valid."
    assert missing not in json.dumps(error)


@pytest.mark.parametrize(
    "change",
    [
        {"order_total_cents": "4500"},
        {"order_total_cents": True},
        {"order_total_cents": None},
        {"order_total_cents": 4500.5},
        {"order_total_cents": -1},
        {"order_total_cents": 100000001},
        {"item_count": 0},
        {"item_count": 11},
        {"max_quantity": 11},
        {"account_age_days": -1},
        {"orders_last_24h": 1001},
        {"hour_utc": 24},
        {"hour_utc": -1},
        {"country_changed": 2},
        {"country_changed": "yes"},
        {"actor": "moderator"},
    ],
)
def test_t_tru_019_a_value_that_is_not_a_number_or_is_out_of_range_is_refused(api: Any, change: dict[str, Any]) -> None:
    response = post(api, {**TYPICAL, **change})
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "E_VALIDATION"


def test_t_tru_019_a_body_that_is_not_json_or_not_an_object_is_refused(api: Any) -> None:
    client, headers, _ = api
    assert client.post("/v1/orders/score", content=b"{not json", headers=headers).status_code == 400
    assert post(api, [TYPICAL]).status_code == 400
    assert post(api, None).status_code == 400


def test_t_sec_005_only_orders_may_score_an_order(env: dict[str, str]) -> None:
    client, _ = make_client(env)
    for caller, status in (("orders", 200), ("catalog", 403), ("community", 403)):
        response = client.post("/v1/orders/score", json=TYPICAL, headers=bearer(env, caller))
        assert response.status_code == status, caller
    assert client.post("/v1/orders/score", json=TYPICAL).status_code == 401


# The thresholds are applied as written: a tree that is one leaf gives one constant score.
def constant_model_dir(source: Path, target: Path, probability: float, flag: float) -> Path:
    shutil.copytree(source, target)
    (target / "fraud.json").write_text(json.dumps(fraud_document(leaf_tree(probability), flag)), encoding="utf-8")
    return target


@pytest.mark.parametrize(
    ("probability", "decision", "reason"),
    [(0.1, "allow", "none"), (0.3, "flag", "fraud_cost_threshold"), (0.8999, "flag", "fraud_cost_threshold"), (0.9001, "block", "fraud_high"), (0.99, "block", "fraud_high")],
)
def test_t_tru_017_the_decision_follows_the_stored_threshold_and_0_9(env: dict[str, str], fixture_model_dir: Path, tmp_path: Path, probability: float, decision: str, reason: str) -> None:
    models = constant_model_dir(fixture_model_dir, tmp_path / "models", probability, 0.2)
    client, _ = make_client({**env, "MODEL_DIR": str(models)})
    response = client.post("/v1/orders/score", json=TYPICAL, headers=bearer(env, "orders"))
    assert response.status_code == 200
    data = response.json()
    assert (data["decision"], data["reason"]) == (decision, reason)
    assert data["score"] == pytest.approx(probability, abs=1e-9)
    assert data["thresholds"] == {"flag": 0.2, "block": 0.9}


def test_t_tru_017_a_score_exactly_at_the_stored_threshold_is_flagged(env: dict[str, str], fixture_model_dir: Path, tmp_path: Path) -> None:
    first = constant_model_dir(fixture_model_dir, tmp_path / "first", 0.4, 0.2)
    client, _ = make_client({**env, "MODEL_DIR": str(first)})
    score = client.post("/v1/orders/score", json=TYPICAL, headers=bearer(env, "orders")).json()["score"]
    second = constant_model_dir(fixture_model_dir, tmp_path / "second", 0.4, score)
    client, _ = make_client({**env, "MODEL_DIR": str(second)})
    data = client.post("/v1/orders/score", json=TYPICAL, headers=bearer(env, "orders")).json()
    assert data["decision"] == "flag" and data["score"] == score


@pytest.mark.parametrize(
    "change",
    [
        lambda d: d.pop("feature_names"),
        lambda d: d.pop("nodes"),
        lambda d: d.update(kind="text"),
        lambda d: d.update(name="spam"),
        lambda d: d.update(extra_field=1),
        lambda d: d.update(format_version=1),
        lambda d: d.update(model_type="logistic_regression"),
        lambda d: d.update(coef=[0.1] * 7),
        lambda d: d.update(feature_names=["order_total_cents"] * 7),
        lambda d: d.update(feature_names=["a", "b", "c", "d", "e", "f", "g"]),
        lambda d: d.update(thresholds={"flag": 0.0, "block": 0.9}),
        lambda d: d.update(thresholds={"flag": 0.95, "block": 0.9}),
        lambda d: d.update(thresholds={"flag": 0.2, "block": 0.5}),
        lambda d: d.update(thresholds={"flag": 0.2}),
        # a malformed tree: a missing child, a cycle, a probability outside 0 to 1, a depth over the limit
        lambda d: d.update(nodes=[{"feature": 3, "threshold": 6.5, "left": 1}, {"probability": 0.2}]),
        lambda d: d.update(nodes=[{"feature": 3, "threshold": 6.5, "left": 1, "right": 0}, {"probability": 0.2}]),
        lambda d: d.update(nodes=[{"feature": 3, "threshold": 6.5, "left": 1, "right": 2}, {"probability": 1.5}, {"probability": 0.1}]),
        lambda d: d.update(nodes=[{"feature": 3, "threshold": 6.5, "left": 1, "right": 2}, {"probability": 0.2}, {"probability": -0.5}]),
        lambda d: d.update(nodes=chain_tree(7)),
        lambda d: d["nodes"][0].update(threshold=1e999),
    ],
)
def test_t_tru_020_an_invalid_fraud_model_file_stops_the_start(env: dict[str, str], fixture_model_dir: Path, tmp_path: Path, change: Any) -> None:
    models = tmp_path / "models"
    shutil.copytree(fixture_model_dir, models)
    document = json.loads((models / "fraud.json").read_text(encoding="utf-8"))
    change(document)
    (models / "fraud.json").write_text(json.dumps(document), encoding="utf-8")
    with pytest.raises(ModelFileError):
        make_client({**env, "MODEL_DIR": str(models)})


def test_t_tru_020_a_missing_fraud_model_file_stops_the_start(env: dict[str, str], fixture_model_dir: Path, tmp_path: Path) -> None:
    models = tmp_path / "models"
    shutil.copytree(fixture_model_dir, models)
    (models / "fraud.json").unlink()
    with pytest.raises(ModelFileError, match="fraud"):
        make_client({**env, "MODEL_DIR": str(models)})


def test_t_tru_022_the_service_gives_the_leaf_value_of_the_file(api: Any, fixture_model_dir: Path) -> None:
    """The service answers with the leaf an order reaches in the file (read here by a second, independent walker)."""
    document = json.loads((fixture_model_dir / "fraud.json").read_text(encoding="utf-8"))
    orders = (RISKY, TYPICAL, {**TYPICAL, "order_total_cents": 0, "hour_utc": 0}, {**RISKY, "order_total_cents": 100000000}, {**TYPICAL, "account_age_days": 0})
    for order in orders:
        expected = document["nodes"][walk_leaf(document["nodes"], order)]["probability"]
        assert post(api, order).json()["score"] == pytest.approx(expected, abs=1e-12)


def test_t_tru_037_an_order_far_outside_the_training_range_scores_no_higher_than_the_largest_leaf(api: Any, fixture_model_dir: Path) -> None:
    """The contract example of an extreme order (total 9,900,000, ten items) no longer scores about 1.0 (D-90 item 6, D-93)."""
    document = json.loads((fixture_model_dir / "fraud.json").read_text(encoding="utf-8"))
    largest = max(node["probability"] for node in document["nodes"] if "probability" in node)
    extreme = {"order_total_cents": 9900000, "item_count": 10, "max_quantity": 10, "account_age_days": 0, "orders_last_24h": 6, "hour_utc": 3, "country_changed": 1}
    for order in (extreme, {**extreme, "order_total_cents": 100000000, "orders_last_24h": 1000}):
        data = post(api, order).json()
        OrderScoreResponse.model_validate(data)
        assert data["score"] <= largest
