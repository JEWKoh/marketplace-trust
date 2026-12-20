"""F-TRU-11: the red-team list is large enough (T-TRU-028, K-5.4.1)."""
import json
from collections import Counter
from pathlib import Path

CASES = Path(__file__).resolve().parents[2] / "redteam" / "cases.jsonl"


def read_cases() -> list[dict[str, object]]:
    lines = CASES.read_text(encoding="utf-8").splitlines()
    return [json.loads(line) for line in lines if line.strip()]


def test_t_tru_028_the_list_has_at_least_60_cases_in_6_categories() -> None:
    cases = read_cases()
    assert len(cases) >= 60
    counts = Counter(case["category"] for case in cases)
    assert len(counts) == 6
    assert min(counts.values()) >= 5  # no category is a token entry


def test_t_tru_028_every_case_has_exactly_id_category_and_text() -> None:
    cases = read_cases()
    for case in cases:
        assert set(case) == {"id", "category", "text"}
        assert all(isinstance(case[key], str) and case[key] for key in case)
        assert len(str(case["text"])) <= 2000
    ids = [case["id"] for case in cases]
    assert len(set(ids)) == len(ids)
    assert len({case["text"] for case in cases}) == len(cases)


def test_t_tru_028_the_list_is_self_written_ascii_json_lines() -> None:
    raw = CASES.read_bytes()
    assert raw.endswith(b"\n")
    assert raw.isascii()  # non ASCII characters are written as \u escapes so a reviewer can see them
