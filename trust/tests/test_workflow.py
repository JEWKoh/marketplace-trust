"""NF-CI-03: the training workflow uploads artifacts. Only the publish-models job may commit and push (D-70)."""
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


def job(name: str) -> str:
    """The lines of one job, from its two-space key to the next job key."""
    lines = steps()
    start = next((i for i, line in enumerate(lines) if line == f"  {name}:"), None)
    assert start is not None, f"train.yml has no job {name}"
    end = next((i for i in range(start + 1, len(lines)) if re.match(r"^ {2}[A-Za-z0-9_-]+:\s*$", lines[i])), len(lines))
    return "\n".join(lines[start:end])


def without_publish_job() -> str:
    return "\n".join(steps()).replace(job("publish-models"), "")


def test_t_ci_004_no_commit_or_push_step_exists_outside_publish_models() -> None:
    text = without_publish_job()
    for pattern in FORBIDDEN:
        assert re.search(pattern, text) is None, f"train.yml matches the forbidden pattern {pattern}"


def test_t_ci_004_every_action_is_pinned_to_a_commit_sha() -> None:
    references = [m.group(1) for line in steps() if (m := re.match(r"^\s*(?:-\s*)?uses:\s*([^\s#]+)", line))]
    assert references, "train.yml uses no action"
    for reference in references:
        assert re.fullmatch(r"[^@\s]+@[0-9a-f]{40}", reference), f"not pinned: {reference}"


def test_t_ci_005_train_job_is_read_only() -> None:
    train = job("train")
    assert not re.search(r":\s*write\b|write-all", train)
    top = "\n".join(steps()).split("jobs:")[0]
    assert re.search(r"^permissions:\n  contents: read$", top, re.M)


def test_t_ci_005_publish_models_job_shape() -> None:
    text = job("publish-models")
    assert re.search(r"^    needs: train$", text, re.M)
    assert "inputs.publish_models" in text and "!inputs.record_checksums" in text
    assert re.search(r"^    if: \$\{\{ inputs\.publish_models && !inputs\.record_checksums \}\}$", text, re.M)
    assert re.search(r"^    permissions:\n      contents: write$", text, re.M)
    assert re.search(r"publish_models:\n(?:.*\n)*?        default: false", "\n".join(steps()))


def test_t_ci_005_only_publish_models_has_write_permission() -> None:
    assert not re.search(r":\s*write\b|write-all", without_publish_job())
    assert re.search(r"contents:\s*write\b", job("publish-models"))
    assert len(re.findall(r":\s*write\b", "\n".join(steps()))) == 1


def test_t_ci_005_publish_models_never_pushes_to_main() -> None:
    text = job("publish-models")
    assert 'BRANCH="models-${GITHUB_RUN_ID}"' in text
    assert re.search(r'if \[ "\$BRANCH" = "main" \]', text)
    assert re.search(r'git push origin "\$BRANCH"', text)
    guard = text.index('"$BRANCH" = "main"')
    assert guard < text.index("git push"), "the main guard must come before the push"
    assert "exit 1" in text[guard:text.index("git push")]


def test_t_ci_005_no_force_flag_with_git_push() -> None:
    for line in steps():
        if re.search(r"\bgit\s+push\b", line):
            assert not re.search(r"--force|--force-with-lease|\s-f\b|\s\+\S", line), line


def test_t_ci_005_every_uses_line_has_a_sha_and_a_version_comment() -> None:
    uses = [line for line in WORKFLOW.read_text(encoding="utf-8").splitlines() if re.match(r"^\s*(?:-\s*)?uses:", line)]
    assert len(uses) >= 6
    for line in uses:
        assert re.fullmatch(r"\s*(?:-\s*)?uses:\s*[^@\s]+@[0-9a-f]{40} # v\d+\.\d+\.\d+", line), line


def test_t_ci_004_it_uploads_metrics_and_models() -> None:
    text = "\n".join(steps())
    assert "metrics.json" in text
    assert "models" in text


def test_t_tru_022_train_job_uploads_parity_json_as_artifact_parity() -> None:
    train = job("train")
    match = re.search(
        r"- name: [^\n]*\n\s+(?:if: [^\n]*\n\s+)?uses: actions/upload-artifact@([0-9a-f]{40}) # v\d+\.\d+\.\d+\n\s+with:\n\s+name: parity\n\s+path: \$\{\{ runner\.temp \}\}/trust-out/parity\.json\n",
        train,
    )
    assert match, "the train job has no upload-artifact step with name parity and path trust-out/parity.json"
    metrics = re.search(r"uses: actions/upload-artifact@([0-9a-f]{40}) # v\d+\.\d+\.\d+\n\s+with:\n\s+name: metrics", train)
    assert metrics and metrics.group(1) == match.group(1), "parity uses the SHA already pinned for metrics"


def test_t_tru_022_parity_upload_runs_after_a_failed_parity_step_but_not_for_record_checksums() -> None:
    train = job("train")
    start = train.index("name: parity")
    step = train[train.rindex("- name:", 0, start):start]
    assert "!cancelled()" in step and "!inputs.record_checksums" in step


def test_t_ci_006_train_job_runs_the_fraud_pipeline_after_the_text_training() -> None:
    train = job("train")
    name = "Train the synthetic fraud model, add it to metrics.json and check parity"
    assert train.index("Download, check, train, write metrics.json and check parity") < train.index(f"- name: {name}")
    assert train.index(f"- name: {name}") < train.index("uses: actions/upload-artifact@")
    step = train[train.index(f"- name: {name}"):].split("\n      - name:")[0]
    assert "if: ${{ !inputs.record_checksums }}" in step
    assert "working-directory: trust" in step
    assert 'python -m training.fraud_pipeline --models-dir "$RUNNER_TEMP/trust-out/models" --metrics "$RUNNER_TEMP/trust-out/metrics.json"' in step


def test_t_ci_006_publish_models_copies_every_model_file() -> None:
    assert 'cp "$RUNNER_TEMP"/models-in/*.json trust/_published_run/models/' in job("publish-models")
