"""F-TRU-12 and F-TRU-13: the synthetic order generator, the fraud model and the cost table (K-8.2.1).

Implementation contract that K-8.2.2 must meet (SPEC.md section 8, DATA.md section 6.1, D-07, D-17):
- `training.synthetic_orders`: `SEED` (42), `ORDER_COUNT` (200000), `FRAUD_RATE` (0.03), `LABEL_NOISE` (0.02),
  `RULES` (a tuple of objects with `.text` and `.weight`, one per row of the DATA.md rule table),
  `generate_orders(seed, count)` returning dicts with the seven features and `is_fraud` (0 or 1), and
  `orders_to_csv(rows)` returning the CSV text. The same seed gives the same text.
- `training.fraud_model`: `COST_MISSED_FRAUD` (50), `COST_HELD_GENUINE` (5), `THRESHOLDS` (0.05 to 0.95, 19 values),
  `cost_table(y_true, probabilities)` returning one dict per threshold (`threshold`, `false_positives`,
  `false_negatives`, `total_cost`; an order is held when its probability is at or above the threshold),
  `choose_threshold(table)` returning the lowest-cost row (the lower threshold on a tie),
  `baseline_costs(y_true)` returning `hold_nothing` and `hold_everything`, and
  `train_fraud_model(rows, seed)` returning `(document, report)`. The report is the `fraud` part of metrics.json.
No network is used: the data is generated here.
"""
import importlib
import re
from pathlib import Path
from types import ModuleType

import pytest

DATA_MD = Path(__file__).resolve().parents[3] / "DATA.md"
FEATURES = ["order_total_cents", "item_count", "max_quantity", "account_age_days", "orders_last_24h", "hour_utc", "country_changed"]


def load(module: str) -> ModuleType:
    return importlib.import_module(module)


@pytest.fixture(scope="module")
def orders() -> list[dict[str, int]]:
    return load("training.synthetic_orders").generate_orders(42, 200000)  # type: ignore[no-any-return]


def test_t_tru_030_the_same_seed_gives_the_same_data() -> None:
    generator = load("training.synthetic_orders")
    first = generator.orders_to_csv(generator.generate_orders(42, 200000))
    second = generator.orders_to_csv(generator.generate_orders(42, 200000))
    assert first == second
    assert first.encode("utf-8") == second.encode("utf-8")
    assert len(first.splitlines()) == 200001  # header and 200000 orders
    assert first.splitlines()[0] == ",".join([*FEATURES, "is_fraud"])


def test_t_tru_030_another_seed_gives_other_data() -> None:
    generator = load("training.synthetic_orders")
    assert generator.orders_to_csv(generator.generate_orders(42, 500)) != generator.orders_to_csv(generator.generate_orders(43, 500))


def test_t_tru_031_the_fraud_share_is_within_half_a_point_of_3_percent(orders: list[dict[str, int]]) -> None:
    generator = load("training.synthetic_orders")
    assert generator.SEED == 42 and generator.ORDER_COUNT == 200000 and generator.FRAUD_RATE == 0.03
    assert len(orders) == 200000
    assert {row["is_fraud"] for row in orders} == {0, 1}
    share = sum(row["is_fraud"] for row in orders) / len(orders)
    assert abs(share - 0.03) <= 0.005, share


def test_t_tru_031_features_stay_inside_the_scoring_limits(orders: list[dict[str, int]]) -> None:
    limits = {
        "order_total_cents": (0, 1_000_000),
        "item_count": (1, 10),
        "max_quantity": (1, 10),
        "account_age_days": (0, 36500),
        "orders_last_24h": (0, 1000),
        "hour_utc": (0, 23),
        "country_changed": (0, 1),
    }
    for name, (low, high) in limits.items():
        values = [row[name] for row in orders]
        assert all(isinstance(v, int) for v in values), name
        assert low <= min(values) and max(values) <= high, name


def documented_rules() -> set[tuple[str, float]]:
    text = DATA_MD.read_text(encoding="utf-8")
    table = text.split("| Condition | Added to the score |", 1)[1].split("\n\n", 1)[0]
    rows = re.findall(r"^\| (.+?) \| ([0-9.]+) \|$", table, flags=re.MULTILINE)
    return {(condition, float(weight)) for condition, weight in rows}


def test_t_tru_032_every_documented_rule_is_in_the_code_and_every_coded_rule_is_documented() -> None:
    generator = load("training.synthetic_orders")
    documented = documented_rules()
    coded = {(rule.text, rule.weight) for rule in generator.RULES}
    assert len(documented) == 6
    assert documented == coded


def test_t_tru_032_the_documented_rate_and_noise_match_the_code_constants() -> None:
    generator = load("training.synthetic_orders")
    text = DATA_MD.read_text(encoding="utf-8")
    assert "Fraud rate 3 percent" in text and generator.FRAUD_RATE == 0.03
    assert "Label noise 2 percent" in text and generator.LABEL_NOISE == 0.02


def test_t_tru_033_the_cost_table_has_19_rows_with_the_three_counts() -> None:
    model = load("training.fraud_model")
    table = model.cost_table([1, 0, 0, 1, 0], [0.9, 0.5, 0.06, 0.04, 0.2])
    assert [row["threshold"] for row in table] == [round(0.05 * i, 2) for i in range(1, 20)]
    assert all(set(row) == {"threshold", "false_positives", "false_negatives", "total_cost"} for row in table)
    by_threshold = {row["threshold"]: row for row in table}
    # at 0.05 the orders 0.9, 0.5, 0.06 and 0.2 are held, so 3 genuine orders are held and the fraud at 0.04 is missed
    assert by_threshold[0.05] == {"threshold": 0.05, "false_positives": 3, "false_negatives": 1, "total_cost": 3 * 5 + 1 * 50}
    assert by_threshold[0.5] == {"threshold": 0.5, "false_positives": 1, "false_negatives": 1, "total_cost": 1 * 5 + 1 * 50}
    assert by_threshold[0.95] == {"threshold": 0.95, "false_positives": 0, "false_negatives": 2, "total_cost": 2 * 50}
    assert model.COST_MISSED_FRAUD == 50 and model.COST_HELD_GENUINE == 5
    assert len(model.THRESHOLDS) == 19


def test_t_tru_033_an_order_at_exactly_the_threshold_is_held() -> None:
    model = load("training.fraud_model")
    row = next(r for r in model.cost_table([0], [0.35]) if r["threshold"] == 0.35)
    assert row["false_positives"] == 1


def test_t_tru_033_training_splits_60_20_20_stratified_and_writes_the_table(orders: list[dict[str, int]]) -> None:
    model = load("training.fraud_model")
    document, report = model.train_fraud_model(orders, 42)
    assert report["split"] == {"train": 120000, "validation": 40000, "test": 40000}
    assert len(report["cost_table"]) == 19
    assert report["costs"] == {"missed_fraud": 50, "held_genuine": 5}
    assert document["thresholds"]["flag"] == report["chosen_threshold"]
    assert document["thresholds"]["block"] == 0.9
    assert document["feature_names"] == FEATURES
    for part, size in report["split"].items():
        share = report["fraud_share"][part]
        assert abs(share - 0.03) <= 0.005, (part, share)
        assert size > 0


def test_t_tru_033_the_balanced_variant_is_reported_for_comparison(orders: list[dict[str, int]]) -> None:
    model = load("training.fraud_model")
    _, report = model.train_fraud_model(orders, 42)
    variant = report["balanced_variant"]
    assert len(variant["cost_table"]) == 19
    assert {"chosen_threshold", "test"} <= set(variant)


def test_t_tru_034_the_row_with_the_lowest_cost_is_chosen() -> None:
    model = load("training.fraud_model")
    table = [
        {"threshold": 0.05, "false_positives": 90, "false_negatives": 0, "total_cost": 450},
        {"threshold": 0.10, "false_positives": 30, "false_negatives": 1, "total_cost": 200},
        {"threshold": 0.15, "false_positives": 10, "false_negatives": 2, "total_cost": 150},
        {"threshold": 0.20, "false_positives": 0, "false_negatives": 4, "total_cost": 200},
    ]
    assert model.choose_threshold(table) == table[2]


def test_t_tru_034_a_tie_goes_to_the_lower_threshold() -> None:
    model = load("training.fraud_model")
    table = [
        {"threshold": 0.30, "false_positives": 10, "false_negatives": 1, "total_cost": 100},
        {"threshold": 0.20, "false_positives": 10, "false_negatives": 1, "total_cost": 100},
        {"threshold": 0.40, "false_positives": 0, "false_negatives": 3, "total_cost": 150},
    ]
    assert model.choose_threshold(table)["threshold"] == 0.20


def test_t_tru_035_hold_nothing_and_hold_everything_are_costed() -> None:
    model = load("training.fraud_model")
    assert model.baseline_costs([1, 0, 0, 0, 1]) == {"hold_nothing": 2 * 50, "hold_everything": 3 * 5}
    assert model.baseline_costs([0, 0]) == {"hold_nothing": 0, "hold_everything": 10}


def test_t_tru_035_the_report_gives_the_test_cost_next_to_both_baselines(orders: list[dict[str, int]]) -> None:
    model = load("training.fraud_model")
    _, report = model.train_fraud_model(orders, 42)
    test = report["test"]
    assert {"threshold", "false_positives", "false_negatives", "total_cost", "hold_nothing_cost", "hold_everything_cost"} <= set(test)
    assert test["threshold"] == report["chosen_threshold"]
    assert test["total_cost"] == test["false_positives"] * 5 + test["false_negatives"] * 50
    test_fraud = round(report["fraud_share"]["test"] * report["split"]["test"])
    assert test["hold_nothing_cost"] == test_fraud * 50
    assert test["hold_everything_cost"] == (report["split"]["test"] - test_fraud) * 5


def test_t_tru_030_training_twice_gives_the_same_files(orders: list[dict[str, int]]) -> None:
    model = load("training.fraud_model")
    assert model.train_fraud_model(orders, 42) == model.train_fraud_model(orders, 42)
