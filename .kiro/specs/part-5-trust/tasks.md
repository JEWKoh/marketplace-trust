# Part 5: Trust with text models and training workflow: tasks

Format: FRAMEWORK.md section 2.4. Commit message: `<type>(<scope>): <summary> [K-x.y.z]`. One service per commit. Order inside a batch: feature file, failing tests, implementation, refactor. Ids and checkboxes are the same as in SPEC.md section 2.

## Batch 5.1: Senior review of the Part 4 pull request      Services touched: repo

Depends on: Part 4 pull request open

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-5.1.1 | docs | In a new session run /code-review-and-quality as a senior reviewer on the Part 4 pull request. Label findings Critical, Required, Optional or Nit with file and line. Change no code in this task. | none | none | Part 4 pull request open |
| K-5.1.2 | fix | Fix only Critical and Required findings, one round, one commit per service. Record every unfixed finding in PROGRESS.md. | none | none | K-5.1.1 |

## Batch 5.2: Training pipeline, datasets and metrics.json      Services touched: trust

Covers: F-TRU-10, NF-CI-03, NF-ML-01
Depends on: Batch 5.1

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-5.2.1 | test | Feature file and failing tests for the training pipeline and metrics.json. | F-TRU-10, NF-CI-03, NF-ML-01 | T-TRU-025..T-TRU-027, T-CI-004, T-ML-001 | K-5.1.2 |
| K-5.2.2 | feat | Implement the training pipeline and metrics.json so that the tests pass. | F-TRU-10, NF-CI-03, NF-ML-01 | T-TRU-025..T-TRU-027, T-CI-004, T-ML-001 | K-5.2.1 |

## Batch 5.3: Trust text scoring API and plain model evaluation      Services touched: trust

Covers: F-TRU-01..F-TRU-06, F-TRU-08, F-TRU-09, NF-SEC-01, NF-SEC-03..NF-SEC-05, NF-SEC-10, NF-DAT-04, NF-COD-01, NF-COD-04, NF-OBS-01..NF-OBS-03, NF-ZT-01..NF-ZT-04, NF-ZT-06, NF-SEC-15, NF-SEC-17
Depends on: Batch 5.2

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-5.3.1 | test | Feature file and failing tests for the text scoring API and the plain model evaluation. | F-TRU-01..F-TRU-06, F-TRU-08, F-TRU-09, NF-SEC-01, NF-SEC-03..NF-SEC-05, NF-SEC-10, NF-DAT-04, NF-COD-01, NF-COD-04, NF-OBS-01..NF-OBS-03, NF-ZT-01..NF-ZT-04, NF-ZT-06, NF-SEC-15, NF-SEC-17 | T-TRU-001..T-TRU-016, T-TRU-020..T-TRU-024, T-SEC-001..T-SEC-002, T-SEC-005..T-SEC-010, T-SEC-018..T-SEC-019, T-SEC-028..T-SEC-029, T-SEC-032..T-SEC-033, T-DAT-008..T-DAT-009, T-COD-001..T-COD-002, T-COD-005, T-OBS-001..T-OBS-006, T-ZT-001..T-ZT-008, T-ZT-011..T-ZT-013 | K-5.2.2 |
| K-5.3.2 | feat | Implement the text scoring API and the plain model evaluation so that the tests pass. | F-TRU-01..F-TRU-06, F-TRU-08, F-TRU-09, NF-SEC-01, NF-SEC-03..NF-SEC-05, NF-SEC-10, NF-DAT-04, NF-COD-01, NF-COD-04, NF-OBS-01..NF-OBS-03, NF-ZT-01..NF-ZT-04, NF-ZT-06, NF-SEC-15, NF-SEC-17 | T-TRU-001..T-TRU-016, T-TRU-020..T-TRU-024, T-SEC-001..T-SEC-002, T-SEC-005..T-SEC-010, T-SEC-018..T-SEC-019, T-SEC-028..T-SEC-029, T-SEC-032..T-SEC-033, T-DAT-008..T-DAT-009, T-COD-001..T-COD-002, T-COD-005, T-OBS-001..T-OBS-006, T-ZT-001..T-ZT-008, T-ZT-011..T-ZT-013 | K-5.3.1 |

## Batch 5.4: Injection red-team list and report      Services touched: trust

Covers: F-TRU-11
Depends on: Batch 5.3

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-5.4.1 | test | Feature file and failing tests for the red-team list and report. | F-TRU-11 | T-TRU-028..T-TRU-029 | K-5.3.2 |
| K-5.4.2 | feat | Implement the red-team list and report so that the tests pass. | F-TRU-11 | T-TRU-028..T-TRU-029 | K-5.4.1 |

## Batch 5.5: Catalog wired to trust and the moderation client, fail-safe      Services touched: catalog

Covers: F-CAT-09
Depends on: Batch 5.3

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-5.5.1 | test | Feature file and failing tests for trust scoring, the moderation client with its fake, and the fail-safe path; delete the PublishAllScorer. | F-CAT-09 | T-CAT-025..T-CAT-030 | K-5.3.2 |
| K-5.5.2 | feat | Implement trust scoring, the moderation client with its fake, and the fail-safe path; delete the PublishAllScorer so that the tests pass. | F-CAT-09 | T-CAT-025..T-CAT-030 | K-5.5.1 |

## Batch 5.6: Web status words for held and blocked listings      Services touched: web

Covers: F-WEB-11, NF-ST-02
Depends on: Batch 5.5

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-5.6.1 | test | Feature file and failing tests for the status words on the seller dashboard. | F-WEB-11, NF-ST-02 | T-WEB-026..T-WEB-027, T-ST-002 | K-5.5.2 |
| K-5.6.2 | feat | Implement the status words on the seller dashboard so that the tests pass. | F-WEB-11, NF-ST-02 | T-WEB-026..T-WEB-027, T-ST-002 | K-5.6.1 |

## Batch 5.7: Part 5 coverage and scan report      Services touched: repo

Covers: NF-TST-03
Depends on: the other batches of Part 5

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-5.7.1 | chore | Measure coverage per package against the section 11.1 targets, list important untested behaviour, add no test only to raise a number. | NF-TST-03 | T-TST-003 | K-5.6.2 |
| K-5.7.2 | chore | Run npm audit and pip-audit for every package that exists and report the findings. Do not upgrade any package to fix a finding (section 21). | none | none | K-5.7.1 |
| K-5.7.3 | chore | Open the Part 5 pull request with at most 10 lines, update PROGRESS.md, and tick the Part 5 done-when list except the User check lines. | none | none | K-5.7.2 |
