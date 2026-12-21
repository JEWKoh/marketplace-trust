"""F-TRU-07, F-TRU-08: the order scoring API on the fraud model (K-8.3.1).

The model is trained by the training code from the seeded synthetic orders (see model_fixtures.build_fraud_model).
Implementation contract for K-8.3.2:
- `POST /v1/orders/score` takes the seven features (contracts OrderScoreRequest), caller `orders` only, and answers
  with OrderScoreResponse: `score`, `decision`, `reason`, `thresholds` (`flag` from the model file, `block` 0.9).
- The decision is flag at or above the stored flag threshold and below 0.9, block at 0.9 or more, otherwise allow.
  The reason is `fraud_cost_threshold` for flag, `fraud_high` for block and `none` for allow.
- `src.domain.model_file.load_fraud_model(path)` loads and validates `fraud.json`; the service does not start
  without it (`ModelFileError`).
"""
import json
import math
import shutil
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app_helpers import bearer, make_client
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


# The thresholds are applied as written: a model with no weights gives one constant score.
def constant_model_dir(source: Path, target: Path, probability: float, flag: float) -> Path:
    shutil.copytree(source, target)
    document = json.loads((source / "fraud.json").read_text(encoding="utf-8"))
    document["coef"] = [0.0] * len(document["coef"])
    document["intercept"] = math.log(probability / (1 - probability))
    document["thresholds"] = {"flag": flag, "block": 0.9}
    (target / "fraud.json").write_text(json.dumps(document), encoding="utf-8")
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
        lambda d: d.update(kind="text"),
        lambda d: d.update(name="spam"),
        lambda d: d.update(extra_field=1),
        lambda d: d.update(format_version=2),
        lambda d: d["coef"].pop(),
        lambda d: d["mean"].append(1.0),
        lambda d: d["scale"].__setitem__(0, 0.0),
        lambda d: d["scale"].__setitem__(0, -1.0),
        lambda d: d["coef"].__setitem__(0, 1e999),
        lambda d: d.update(intercept="high"),
        lambda d: d.update(feature_names=["order_total_cents"] * 7),
        lambda d: d.update(feature_names=["a", "b", "c", "d", "e", "f", "g"]),
        lambda d: d.update(thresholds={"flag": 0.0, "block": 0.9}),
        lambda d: d.update(thresholds={"flag": 0.95, "block": 0.9}),
        lambda d: d.update(thresholds={"flag": 0.2, "block": 0.5}),
        lambda d: d.update(thresholds={"flag": 0.2}),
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


def test_t_tru_022_the_service_gives_the_probability_of_the_training_code(api: Any, fixture_model_dir: Path) -> None:
    """Parity of the loaded model with the numbers in the file for a spread of orders (the training run checks scikit-learn)."""
    document = json.loads((fixture_model_dir / "fraud.json").read_text(encoding="utf-8"))
    for order in (RISKY, TYPICAL, {**TYPICAL, "order_total_cents": 0, "hour_utc": 0}, {**RISKY, "order_total_cents": 100000000}):
        z = document["intercept"] + sum(
            c * (order[n] - m) / s for n, m, s, c in zip(document["feature_names"], document["mean"], document["scale"], document["coef"])
        )
        expected = 1 / (1 + math.exp(-z))
        assert post(api, order).json()["score"] == pytest.approx(expected, abs=1e-9)
