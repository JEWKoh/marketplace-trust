# Part 6: Community with messages, reviews and sentiment: tasks

Format: FRAMEWORK.md section 2.4. Commit message: `<type>(<scope>): <summary> [K-x.y.z]`. One service per commit. Order inside a batch: feature file, failing tests, implementation, refactor. Ids and checkboxes are the same as in SPEC.md section 2.

## Batch 6.1: Senior review of the Part 5 pull request      Services touched: repo

Depends on: Part 5 pull request open

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-6.1.1 | docs | In a new session run /code-review-and-quality as a senior reviewer on the Part 5 pull request. Label findings Critical, Required, Optional or Nit with file and line. Change no code in this task. | none | none | Part 5 pull request open |
| K-6.1.2 | fix | Fix only Critical and Required findings, one round, one commit per service. Record every unfixed finding in PROGRESS.md. | none | none | K-6.1.1 |

## Batch 6.2: Community messages      Services touched: community

Covers: F-COM-01..F-COM-03, F-COM-10, NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03, NF-SEC-15, NF-SEC-17
Depends on: Batch 6.1

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-6.2.1 | test | Feature file and failing tests for messages. | F-COM-01..F-COM-03, F-COM-10, NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03, NF-SEC-15, NF-SEC-17 | T-COM-001..T-COM-013, T-COM-032..T-COM-033, T-OBS-001..T-OBS-006, T-SEC-001..T-SEC-010, T-SEC-020..T-SEC-021, T-SEC-028..T-SEC-029, T-SEC-032..T-SEC-033, T-ZT-001..T-ZT-013, T-DAT-005..T-DAT-007, T-FS-001..T-FS-004, T-COD-001..T-COD-002, T-COD-004 | K-6.1.2 |
| K-6.2.2 | feat | Implement messages so that the tests pass. | F-COM-01..F-COM-03, F-COM-10, NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03, NF-SEC-15, NF-SEC-17 | T-COM-001..T-COM-013, T-COM-032..T-COM-033, T-OBS-001..T-OBS-006, T-SEC-001..T-SEC-010, T-SEC-020..T-SEC-021, T-SEC-028..T-SEC-029, T-SEC-032..T-SEC-033, T-ZT-001..T-ZT-013, T-DAT-005..T-DAT-007, T-FS-001..T-FS-004, T-COD-001..T-COD-002, T-COD-004 | K-6.2.1 |

## Batch 6.3: Web inbox and message seller      Services touched: web

Covers: F-WEB-12
Depends on: Batch 6.2

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-6.3.1 | test | Feature file and failing tests for the inbox and the message seller form. | F-WEB-12 | T-WEB-028..T-WEB-030 | K-6.2.2 |
| K-6.3.2 | feat | Implement the inbox and the message seller form so that the tests pass. | F-WEB-12 | T-WEB-028..T-WEB-030 | K-6.3.1 |

## Batch 6.4: Community product reviews and sentiment      Services touched: community

Covers: F-COM-04..F-COM-09, F-COM-11
Depends on: Batch 6.3

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-6.4.1 | test | Feature file and failing tests for product reviews, sentiment summaries and the disagreement signal. | F-COM-04..F-COM-09, F-COM-11 | T-COM-014..T-COM-031, T-COM-034..T-COM-035 | K-6.3.2 |
| K-6.4.2 | feat | Implement product reviews, sentiment summaries and the disagreement signal so that the tests pass. | F-COM-04..F-COM-09, F-COM-11 | T-COM-014..T-COM-031, T-COM-034..T-COM-035 | K-6.4.1 |

## Batch 6.5: Web reviews, sentiment summaries and seller trend      Services touched: web

Covers: F-WEB-17..F-WEB-19
Depends on: Batch 6.4

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-6.5.1 | test | Feature file and failing tests for the review form, the summaries and the seller trend. | F-WEB-17..F-WEB-19 | T-WEB-039..T-WEB-045 | K-6.4.2 |
| K-6.5.2 | feat | Implement the review form, the summaries and the seller trend so that the tests pass. | F-WEB-17..F-WEB-19 | T-WEB-039..T-WEB-045 | K-6.5.1 |

## Batch 6.6: Part 6 coverage and scan report      Services touched: repo

Covers: NF-TST-03
Depends on: the other batches of Part 6

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-6.6.1 | chore | Measure coverage per package against the section 11.1 targets, list important untested behaviour, add no test only to raise a number. | NF-TST-03 | T-TST-003 | K-6.5.2 |
| K-6.6.2 | chore | Run npm audit and pip-audit for every package that exists and report the findings. Do not upgrade any package to fix a finding (section 21). | none | none | K-6.6.1 |
| K-6.6.3 | chore | Open the Part 6 pull request with at most 10 lines, update PROGRESS.md, and tick the Part 6 done-when list except the User check lines. | none | none | K-6.6.2 |
