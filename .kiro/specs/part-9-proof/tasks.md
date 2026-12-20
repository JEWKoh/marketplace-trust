# Part 9: Proof: tasks

Format: FRAMEWORK.md section 2.4. Commit message: `<type>(<scope>): <summary> [K-x.y.z]`. One service per commit. Order inside a batch: feature file, failing tests, implementation, refactor. Ids and checkboxes are the same as in SPEC.md section 2.

## Batch 9.1: Senior review of the Part 8 pull request      Services touched: repo

Depends on: Part 8 pull request open

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-9.1.1 | docs | In a new session run /code-review-and-quality as a senior reviewer on the Part 8 pull request. Label findings Critical, Required, Optional or Nit with file and line. Change no code in this task. | none | none | Part 8 pull request open |
| K-9.1.2 | fix | Fix only Critical and Required findings, one round, one commit per service. Record every unfixed finding in PROGRESS.md. | none | none | K-9.1.1 |

## Batch 9.2: End-to-end flows and axe checks in GitHub Actions      Services touched: platform

Covers: NF-TST-04, NF-A11Y-05, NF-DOC-04, NF-DOC-05
Depends on: Batch 9.1

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-9.2.1 | test | Feature file and failing tests for the Playwright flows and axe checks, following the proof script in section 23. | NF-TST-04, NF-A11Y-05, NF-DOC-04, NF-DOC-05 | T-TST-004, T-A11Y-008, T-DOC-006..T-DOC-009 | K-9.1.2 |
| K-9.2.2 | feat | Implement the Playwright flows and axe checks, so that the tests pass, following the proof script in section 23. | NF-TST-04, NF-A11Y-05, NF-DOC-04, NF-DOC-05 | T-TST-004, T-A11Y-008, T-DOC-006..T-DOC-009 | K-9.2.1 |

## Batch 9.3: README proof and final checks      Services touched: platform

Depends on: Batch 9.2

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-9.3.1 | docs | Add to the README only the files and numbers the owner has committed under docs/proof/, and run the README proof check. | none | none | K-9.2.2 |
| K-9.3.2 | chore | Run the full check scripts, the scans (report only) and update PROGRESS.md. | none | none | K-9.3.1 |

## Batch 9.4: Junior review of the whole project      Services touched: repo

Covers: NF-PRC-02
Depends on: Batch 9.3

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-9.4.1 | docs | In a new session run /code-review-and-quality as a junior reviewer on the whole repository. Label findings and change no code. | NF-PRC-02 | T-PRC-002 | K-9.3.2 |
| K-9.4.2 | fix | Fix only Critical and Required findings in one round and record the rest in PROGRESS.md. | NF-PRC-02 | T-PRC-002 | K-9.4.1 |
