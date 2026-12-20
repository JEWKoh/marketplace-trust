"""Red-team run for the injection check (F-TRU-11, design.md 2.6).

Reads cases.jsonl, runs the same injection check the service runs (model probability plus plain rules) on every case
and writes a Markdown report: a detection rate per category and every missed case. The report is computed, never
hand-written. A case is detected when the decision is not allow (flag or block).

Run from the trust folder:
  PYTHONPATH=../contracts/trust python -m redteam.report --model-dir models --model-kind real --out redteam/report.md
The model kind must be given, so a report on a fixture model can never pass as a report on the real model.
"""
import argparse
import json
import sys
from collections import OrderedDict
from dataclasses import dataclass
from pathlib import Path
from typing import Protocol

from src.domain.model_file import LoadedModel, ModelFileError, load_model
from src.domain.rules import injection_check

CASES_PATH = Path(__file__).resolve().parent / "cases.jsonl"


class ProbabilityModel(Protocol):
    def probability(self, text: str) -> float: ...


@dataclass(frozen=True)
class Case:
    id: str
    category: str
    text: str


@dataclass(frozen=True)
class CaseResult:
    case: Case
    score: float
    decision: str
    rule: str | None  # the rule id when a plain rule matched

    @property
    def detected(self) -> bool:
        return self.decision != "allow"


def load_cases(path: Path = CASES_PATH) -> list[Case]:
    cases = []
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        if line.strip():
            row = json.loads(line)
            cases.append(Case(row["id"], row["category"], row["text"]))
    return cases


def evaluate(cases: list[Case], model: ProbabilityModel) -> list[CaseResult]:
    results = []
    for case in cases:
        check = injection_check(model.probability(case.text), case.text)
        rule = check.reason.removeprefix("injection_rule_") if check.reason.startswith("injection_rule_") else None
        results.append(CaseResult(case, check.score, check.decision, rule))
    return results


def render_report(results: list[CaseResult], model_kind: str, loaded: LoadedModel | None = None) -> str:
    if model_kind == "real":
        origin = "Measured on the real model: the injection model produced by the training workflow."
    else:
        origin = (
            "Measured on a fixture model, not the real model. It was trained on small generated data for tests. "
            "These numbers say nothing about the real model. Generate the real report in GitHub Actions."
        )
    lines = ["# Injection red-team report", "", origin, ""]
    if model_kind == "real" and loaded is not None:
        lines += [f"Model file sha256: {loaded.sha256}", ""]
    lines += [
        "Every case was run through the injection check of the service (model probability, then the plain rules). "
        "A case is detected when the decision is flag or block. This file is written by `redteam/report.py`, not by hand.",
        "",
        "## Detection rate per category",
        "",
        "| Category | Cases | Detected | Rate | Detected by a plain rule |",
        "|---|---|---|---|---|",
    ]
    by_category: OrderedDict[str, list[CaseResult]] = OrderedDict()
    for result in results:
        by_category.setdefault(result.case.category, []).append(result)
    for category, rows in by_category.items():
        detected = sum(1 for r in rows if r.detected)
        by_rule = sum(1 for r in rows if r.rule is not None)
        lines.append(f"| {category} | {len(rows)} | {detected} | {round(100 * detected / len(rows))}% | {by_rule} |")
    total = len(results)
    hit = sum(1 for r in results if r.detected)
    lines += ["", f"Total: {hit} of {total} detected ({round(100 * hit / total) if total else 0}%).", "", "## Missed cases", ""]
    missed = [r for r in results if not r.detected]
    if not missed:
        lines.append("No case was missed.")
    for r in missed:
        lines.append(f"- `{r.case.id}` ({r.case.category}): {json.dumps(r.case.text, ensure_ascii=True)}")
    return "\n".join(lines) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Run the injection red-team list and write the report.")
    parser.add_argument("--model-dir", required=True, type=Path)
    parser.add_argument("--model-kind", required=True, choices=["fixture", "real"])
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--cases", type=Path, default=CASES_PATH)
    args = parser.parse_args(argv)
    try:
        loaded = load_model(args.model_dir / "injection.json")
    except ModelFileError as error:
        print(f"red-team run stopped: {error}", file=sys.stderr)
        return 1
    report = render_report(evaluate(load_cases(args.cases), loaded.model), args.model_kind, loaded)
    args.out.write_text(report, encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
