# Trust: tasks

Format: FRAMEWORK.md section 2.4. Commit message: `<type>(trust): <summary> [K-x.y.z]`. One service per commit. Order inside a batch: feature file, failing tests, implementation, refactor.

## Batch 3.1: Training pipeline, datasets and metrics.json      Services touched: trust

Covers: F-TRU-10, NF-CI-03, NF-ML-01
Depends on: Batch 2.3

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-3.1.1 | test | Feature file and failing tests for Training pipeline, datasets and metrics.json. | F-TRU-10, NF-CI-03, NF-ML-01 | T-TRU-025..T-TRU-027, T-CI-004, T-ML-001 | K-2.3.2 |
| K-3.1.2 | feat | Implement Training pipeline, datasets and metrics.json so that the tests pass. | F-TRU-10, NF-CI-03, NF-ML-01 | T-TRU-025..T-TRU-027, T-CI-004, T-ML-001 | K-3.1.1 |

## Batch 3.2: Trust text scoring API and plain model evaluation      Services touched: trust

Covers: F-TRU-01..F-TRU-06, F-TRU-08, F-TRU-09, NF-SEC-01, NF-SEC-03..NF-SEC-05, NF-SEC-10, NF-DAT-04, NF-COD-01, NF-COD-04, NF-OBS-01..NF-OBS-03, NF-ZT-01..NF-ZT-04, NF-ZT-06
Depends on: Batch 3.1

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-3.2.1 | test | Feature file and failing tests for Trust text scoring API and plain model evaluation. Includes the pattern tests for NF-OBS-01..NF-OBS-03, NF-SEC-01, NF-SEC-03..NF-SEC-05, NF-ZT-01..NF-ZT-04, NF-ZT-06, NF-COD-01 (defined in batch 1.3). | F-TRU-01..F-TRU-06, F-TRU-08, F-TRU-09, NF-SEC-01, NF-SEC-03..NF-SEC-05, NF-SEC-10, NF-DAT-04, NF-COD-01, NF-COD-04, NF-OBS-01..NF-OBS-03, NF-ZT-01..NF-ZT-04, NF-ZT-06 | T-TRU-001..T-TRU-016, T-TRU-020..T-TRU-024, T-SEC-001, T-SEC-002, T-SEC-005..T-SEC-010, T-SEC-018, T-SEC-019, T-DAT-008, T-DAT-009, T-COD-001, T-COD-002, T-COD-005, T-OBS-001..T-OBS-006, T-ZT-001..T-ZT-008, T-ZT-011..T-ZT-013 | K-3.1.2 |
| K-3.2.2 | feat | Implement Trust text scoring API and plain model evaluation so that the tests pass. | F-TRU-01..F-TRU-06, F-TRU-08, F-TRU-09, NF-SEC-01, NF-SEC-03..NF-SEC-05, NF-SEC-10, NF-DAT-04, NF-COD-01, NF-COD-04, NF-OBS-01..NF-OBS-03, NF-ZT-01..NF-ZT-04, NF-ZT-06 | T-TRU-001..T-TRU-016, T-TRU-020..T-TRU-024, T-SEC-001, T-SEC-002, T-SEC-005..T-SEC-010, T-SEC-018, T-SEC-019, T-DAT-008, T-DAT-009, T-COD-001, T-COD-002, T-COD-005, T-OBS-001..T-OBS-006, T-ZT-001..T-ZT-008, T-ZT-011..T-ZT-013 | K-3.2.1 |

## Batch 3.3: Injection red-team list and report      Services touched: trust

Covers: F-TRU-11
Depends on: Batch 3.2

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-3.3.1 | test | Feature file and failing tests for Injection red-team list and report. | F-TRU-11 | T-TRU-028, T-TRU-029 | K-3.2.2 |
| K-3.3.2 | feat | Implement Injection red-team list and report so that the tests pass. | F-TRU-11 | T-TRU-028, T-TRU-029 | K-3.3.1 |

## Batch 6.1: Synthetic orders and fraud model training      Services touched: trust

Covers: F-TRU-12, F-TRU-13
Depends on: Batch 5.7

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-6.1.1 | test | Feature file and failing tests for Synthetic orders and fraud model training. | F-TRU-12, F-TRU-13 | T-TRU-030..T-TRU-035 | K-5.7.2 |
| K-6.1.2 | feat | Implement Synthetic orders and fraud model training so that the tests pass. | F-TRU-12, F-TRU-13 | T-TRU-030..T-TRU-035 | K-6.1.1 |

## Batch 6.2: Trust fraud scoring endpoint      Services touched: trust

Covers: F-TRU-07
Depends on: Batch 6.1

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-6.2.1 | test | Feature file and failing tests for Trust fraud scoring endpoint. | F-TRU-07 | T-TRU-017..T-TRU-019 | K-6.1.2 |
| K-6.2.2 | feat | Implement Trust fraud scoring endpoint so that the tests pass. | F-TRU-07 | T-TRU-017..T-TRU-019 | K-6.2.1 |
