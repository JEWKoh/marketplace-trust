# Part 2: Identity with sign-in pages: tasks

Format: FRAMEWORK.md section 2.4. Commit message: `<type>(<scope>): <summary> [K-x.y.z]`. One service per commit. Order inside a batch: feature file, failing tests, implementation, refactor. Ids and checkboxes are the same as in SPEC.md section 2.

## Batch 2.1: Senior review of the Part 1 pull request      Services touched: repo

Covers: NF-PRC-02
Depends on: Part 1 pull request open

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-2.1.1 | docs | In a new session run /code-review-and-quality as a senior reviewer on the Part 1 pull request. Label findings Critical, Required, Optional or Nit with file and line. Change no code in this task. | NF-PRC-02 | T-PRC-002 | Part 1 pull request open |
| K-2.1.2 | fix | Fix only Critical and Required findings, one round, one commit per service. Record every unfixed finding in PROGRESS.md. | NF-PRC-02 | T-PRC-002 | K-2.1.1 |

## Batch 2.2: Identity service      Services touched: identity

Covers: F-IDN-01..F-IDN-07, NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-07, NF-SEC-12, NF-ZT-01..NF-ZT-04, NF-ZT-06, NF-DAT-03, NF-COD-01, NF-COD-03, NF-SEC-15, NF-SEC-17
Depends on: Batch 2.1

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-2.2.1 | test | Feature file and failing tests for the identity service. | F-IDN-01..F-IDN-07, NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-07, NF-SEC-12, NF-ZT-01..NF-ZT-04, NF-ZT-06, NF-DAT-03, NF-COD-01, NF-COD-03, NF-SEC-15, NF-SEC-17 | T-IDN-001..T-IDN-020, T-OBS-001..T-OBS-006, T-SEC-001..T-SEC-010, T-SEC-013, T-SEC-022..T-SEC-023, T-SEC-028..T-SEC-029, T-SEC-032..T-SEC-033, T-ZT-001..T-ZT-008, T-ZT-011..T-ZT-013, T-DAT-005..T-DAT-007, T-COD-001..T-COD-002, T-COD-004 | K-2.1.2 |
| K-2.2.2 | feat | Implement the identity service so that the tests pass. | F-IDN-01..F-IDN-07, NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-07, NF-SEC-12, NF-ZT-01..NF-ZT-04, NF-ZT-06, NF-DAT-03, NF-COD-01, NF-COD-03, NF-SEC-15, NF-SEC-17 | T-IDN-001..T-IDN-020, T-OBS-001..T-OBS-006, T-SEC-001..T-SEC-010, T-SEC-013, T-SEC-022..T-SEC-023, T-SEC-028..T-SEC-029, T-SEC-032..T-SEC-033, T-ZT-001..T-ZT-008, T-ZT-011..T-ZT-013, T-DAT-005..T-DAT-007, T-COD-001..T-COD-002, T-COD-004 | K-2.2.1 |

## Batch 2.3: Web sign-in and sign-up pages      Services touched: web

Covers: F-WEB-02
Depends on: Batch 2.2

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-2.3.1 | test | Feature file and failing tests for the sign-in, sign-up and become-seller pages. | F-WEB-02 | T-WEB-004..T-WEB-006 | K-2.2.2 |
| K-2.3.2 | feat | Implement the sign-in, sign-up and become-seller pages so that the tests pass. | F-WEB-02 | T-WEB-004..T-WEB-006 | K-2.3.1 |

## Batch 2.4: Part 2 coverage and scan report      Services touched: repo

Covers: NF-TST-03
Depends on: the other batches of Part 2

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-2.4.1 | chore | Measure coverage per package against the section 11.1 targets, list important untested behaviour, add no test only to raise a number. | NF-TST-03 | T-TST-003 | K-2.3.2 |
| K-2.4.2 | chore | Run npm audit and pip-audit for every package that exists and report the findings. Do not upgrade any package to fix a finding (section 21). | none | none | K-2.4.1 |
| K-2.4.3 | chore | Open the Part 2 pull request with at most 10 lines, update PROGRESS.md, and tick the Part 2 done-when list except the User check lines. | none | none | K-2.4.2 |
