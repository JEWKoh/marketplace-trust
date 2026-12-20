"""NF-CI-03: the training workflow uploads artifacts and commits nothing."""
import re
from pathlib import Path

WORKFLOW = Path(__file__).resolve().parents[2] / ".github" / "workflows" / "train.yml"
FORBIDDEN = [
    r"\bgit\s+(commit|push|add|tag|merge)\b",
    r"\bgh\s+(pr|api|release)\b",
    r"git-auto-commit",
    r"create-pull-request",
    r"\bcontents:\s*write\b",
]


def steps() -> list[str]:
    assert WORKFLOW.exists(), "the training workflow .github/workflows/train.yml does not exist"
    lines = [line for line in WORKFLOW.read_text(encoding="utf-8").splitlines() if not line.lstrip().startswith("#")]
    return lines


def test_t_ci_004_an_upload_artifact_step_exists() -> None:
    uses = [line for line in steps() if re.match(r"^\s*(-\s*)?uses:\s*actions/upload-artifact@", line)]
    assert uses, "train.yml has no actions/upload-artifact step"


def test_t_ci_004_no_commit_or_push_step_exists() -> None:
    text = "\n".join(steps())
    for pattern in FORBIDDEN:
        assert re.search(pattern, text) is None, f"train.yml matches the forbidden pattern {pattern}"


def test_t_ci_004_every_action_is_pinned_to_a_commit_sha() -> None:
    references = [m.group(1) for line in steps() if (m := re.match(r"^\s*(?:-\s*)?uses:\s*([^\s#]+)", line))]
    assert references, "train.yml uses no action"
    for reference in references:
        assert re.fullmatch(r"[^@\s]+@[0-9a-f]{40}", reference), f"not pinned: {reference}"


def test_t_ci_004_it_uploads_metrics_and_models() -> None:
    text = "\n".join(steps())
    assert "metrics.json" in text
    assert "models" in text
