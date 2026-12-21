"""Seeded generator of synthetic orders for the fraud model (F-TRU-12, D-07).

The rules below are the documented rules of DATA.md section 6.1 and a test compares the two. The data is
synthetic: results show how well a model recovers these rules and say nothing about real fraud. Only the
standard library is used, so the same seed gives the same bytes. Nothing here reads a file or the network.
"""
import math
import random
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path

SEED = 42
ORDER_COUNT = 200000
FRAUD_RATE = 0.03  # share of fraud labels in the output, before and after the label noise
LABEL_NOISE = 0.02  # share of all labels flipped at random after labelling, half each way

FEATURES = ("order_total_cents", "item_count", "max_quantity", "account_age_days", "orders_last_24h", "hour_utc", "country_changed")

Order = dict[str, int]


@dataclass(frozen=True)
class Rule:
    """One row of the DATA.md rule table: its wording, the amount added to the score and the condition."""

    text: str
    weight: float
    applies: Callable[[Mapping[str, int]], bool]


RULES: tuple[Rule, ...] = (
    Rule("`account_age_days` below 7", 1.6, lambda o: o["account_age_days"] < 7),
    Rule("`orders_last_24h` of 3 or more", 1.4, lambda o: o["orders_last_24h"] >= 3),
    Rule("`order_total_cents` of 50,000 or more", 1.2, lambda o: o["order_total_cents"] >= 50000),
    Rule("`country_changed` is 1", 1.1, lambda o: o["country_changed"] == 1),
    Rule("`hour_utc` from 0 to 5", 0.9, lambda o: 0 <= o["hour_utc"] <= 5),
    Rule("`max_quantity` of 5 or more", 0.8, lambda o: o["max_quantity"] >= 5),
)

# How the features are drawn (DATA.md section 6.1).
MEDIAN_TOTAL_CENTS = 3500
TOTAL_SIGMA = 1.2
TOTAL_CAP_CENTS = 1_000_000
ITEM_MORE_PROBABILITY = 0.35  # geometric-like: each further item has this chance
QUANTITY_MORE_PROBABILITY = 0.3
MEAN_ACCOUNT_AGE_DAYS = 120
ACCOUNT_AGE_CAP_DAYS = 36500
MEAN_ORDERS_LAST_24H = 0.3
COUNTRY_CHANGE_PROBABILITY = 0.05


def _geometric(rng: random.Random, more: float, cap: int) -> int:
    value = 1
    while value < cap and rng.random() < more:
        value += 1
    return value


def _poisson(rng: random.Random, mean: float) -> int:
    limit, product, count = math.exp(-mean), rng.random(), 0
    while product > limit:
        count += 1
        product *= rng.random()
    return count


def _draw_features(rng: random.Random) -> Order:
    total = int(round(MEDIAN_TOTAL_CENTS * math.exp(rng.gauss(0.0, TOTAL_SIGMA))))
    return {
        "order_total_cents": min(total, TOTAL_CAP_CENTS),
        "item_count": _geometric(rng, ITEM_MORE_PROBABILITY, 10),
        "max_quantity": _geometric(rng, QUANTITY_MORE_PROBABILITY, 10),
        "account_age_days": min(int(rng.expovariate(1.0 / MEAN_ACCOUNT_AGE_DAYS)), ACCOUNT_AGE_CAP_DAYS),
        "orders_last_24h": _poisson(rng, MEAN_ORDERS_LAST_24H),
        "hour_utc": rng.randrange(24),
        "country_changed": 1 if rng.random() < COUNTRY_CHANGE_PROBABILITY else 0,
    }


def _logistic(score: float) -> float:
    return 1.0 / (1.0 + math.exp(-score))


def _extra_score(order: Mapping[str, int]) -> float:
    return sum(rule.weight for rule in RULES if rule.applies(order))


def calibrate_base(extras: Sequence[float], target: float) -> float:
    """The base score at which the mean of the logistic of base plus extra is `target` (bisection, rounded to 4 places)."""
    low, high = -30.0, 30.0
    for _ in range(80):
        middle = (low + high) / 2
        if sum(_logistic(middle + extra) for extra in extras) / len(extras) < target:
            low = middle
        else:
            high = middle
    return round((low + high) / 2, 4)


def generate_orders(seed: int = SEED, count: int = ORDER_COUNT) -> list[Order]:
    """`count` orders with the seven features and `is_fraud`. The same seed and count give the same list."""
    if count < 1:
        raise ValueError("count must be at least 1")
    rng = random.Random(seed)
    orders = [_draw_features(rng) for _ in range(count)]
    extras = [_extra_score(order) for order in orders]
    base = calibrate_base(extras, FRAUD_RATE)
    labels = [1 if rng.random() < _logistic(base + extra) else 0 for extra in extras]
    # Label noise: LABEL_NOISE of all labels are flipped, half from fraud to genuine and half from genuine to fraud,
    # so that the fraud rate stays where the calibration put it (D-89).
    flips = round(count * LABEL_NOISE / 2)
    frauds = [i for i, value in enumerate(labels) if value == 1]
    genuine = [i for i, value in enumerate(labels) if value == 0]
    for index in rng.sample(frauds, min(flips, len(frauds))):
        labels[index] = 0
    for index in rng.sample(genuine, min(flips, len(genuine))):
        labels[index] = 1
    for order, label in zip(orders, labels):
        order["is_fraud"] = label
    return orders


def orders_to_csv(rows: Sequence[Mapping[str, int]]) -> str:
    """CSV text with a header, one line per order and a final newline."""
    columns = [*FEATURES, "is_fraud"]
    lines = [",".join(columns)]
    lines.extend(",".join(str(row[name]) for name in columns) for row in rows)
    return "\n".join(lines) + "\n"


def write_orders(path: Path, seed: int = SEED, count: int = ORDER_COUNT) -> Path:
    path = Path(path)
    path.write_text(orders_to_csv(generate_orders(seed, count)), encoding="utf-8", newline="")
    return path
