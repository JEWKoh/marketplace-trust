# Platform (repository, contracts, CI, checks): tasks

Format: FRAMEWORK.md section 2.4. Commit message: `<type>(repo): <summary> [K-x.y.z]`. One service per commit. Order inside a batch: feature file, failing tests, implementation, refactor.

## Batch 1.1: Repository skeleton, contracts and check scripts      Services touched: repository root (contracts, scripts, db, workflows, tests/e2e)

Covers: NF-TST-01, NF-TST-02, NF-CON-01, NF-COD-02, NF-A11Y-01, NF-LIC-01, NF-LIC-03, NF-DOC-01..NF-DOC-03, NF-PRC-01
Depends on: nothing

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-1.1.1 | test | Feature file and failing tests for Repository skeleton, contracts and check scripts. | NF-TST-01, NF-TST-02, NF-CON-01, NF-COD-02, NF-A11Y-01, NF-LIC-01, NF-LIC-03, NF-DOC-01..NF-DOC-03, NF-PRC-01 | T-TST-001, T-TST-002, T-CON-001..T-CON-003, T-COD-003, T-A11Y-001, T-A11Y-002, T-LIC-001..T-LIC-003, T-LIC-005, T-LIC-006, T-DOC-001..T-DOC-005, T-PRC-001 | none |
| K-1.1.2 | chore | Implement Repository skeleton, contracts and check scripts so that the tests pass. | NF-TST-01, NF-TST-02, NF-CON-01, NF-COD-02, NF-A11Y-01, NF-LIC-01, NF-LIC-03, NF-DOC-01..NF-DOC-03, NF-PRC-01 | T-TST-001, T-TST-002, T-CON-001..T-CON-003, T-COD-003, T-A11Y-001, T-A11Y-002, T-LIC-001..T-LIC-003, T-LIC-005, T-LIC-006, T-DOC-001..T-DOC-005, T-PRC-001 | K-1.1.1 |

## Batch 1.2: CI workflows, PostgreSQL schemas and roles      Services touched: repository root (contracts, scripts, db, workflows, tests/e2e)

Covers: NF-SEC-09, NF-ZT-07, NF-DAT-01, NF-DAT-02, NF-LIC-02, NF-CI-01, NF-CI-02
Depends on: Batch 1.1

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-1.2.1 | test | Feature file and failing tests for CI workflows, PostgreSQL schemas and roles. | NF-SEC-09, NF-ZT-07, NF-DAT-01, NF-DAT-02, NF-LIC-02, NF-CI-01, NF-CI-02 | T-SEC-016, T-SEC-017, T-ZT-014, T-ZT-015, T-DAT-001..T-DAT-004, T-LIC-004, T-CI-001..T-CI-003 | K-1.1.2 |
| K-1.2.2 | ci | Implement CI workflows, PostgreSQL schemas and roles so that the tests pass. | NF-SEC-09, NF-ZT-07, NF-DAT-01, NF-DAT-02, NF-LIC-02, NF-CI-01, NF-CI-02 | T-SEC-016, T-SEC-017, T-ZT-014, T-ZT-015, T-DAT-001..T-DAT-004, T-LIC-004, T-CI-001..T-CI-003 | K-1.2.1 |

## Batch 1.5: Part 1 coverage report and senior review      Services touched: repository root (contracts, scripts, db, workflows, tests/e2e)

Covers: NF-TST-03, NF-PRC-02
Depends on: Batch 1.4

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-1.5.1 | chore | Run coverage per package and report it against the SPEC.md targets | NF-TST-03, NF-PRC-02 | T-TST-003, T-PRC-002 | K-1.4.2 |
| K-1.5.2 | docs | Senior review of the whole Part in a new session, fix Critical and Required findings in one round, update PROGRESS.md | NF-TST-03, NF-PRC-02 | T-TST-003, T-PRC-002 | K-1.5.1 |

## Batch 2.3: Part 2 coverage report and senior review      Services touched: repository root (contracts, scripts, db, workflows, tests/e2e)

Covers: process only (NF-TST-03 and NF-PRC-02 where listed)
Depends on: Batch 2.2

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-2.3.1 | chore | Run coverage per package and report it against the SPEC.md targets | none | none | K-2.2.2 |
| K-2.3.2 | docs | Senior review of the whole Part in a new session, fix Critical and Required findings in one round, update PROGRESS.md | none | none | K-2.3.1 |

## Batch 3.4: Part 3 coverage report and senior review      Services touched: repository root (contracts, scripts, db, workflows, tests/e2e)

Covers: process only (NF-TST-03 and NF-PRC-02 where listed)
Depends on: Batch 3.3

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-3.4.1 | chore | Run coverage per package and report it against the SPEC.md targets | none | none | K-3.3.2 |
| K-3.4.2 | docs | Senior review of the whole Part in a new session, fix Critical and Required findings in one round, update PROGRESS.md | none | none | K-3.4.1 |

## Batch 4.4: Part 4 coverage report and senior review      Services touched: repository root (contracts, scripts, db, workflows, tests/e2e)

Covers: process only (NF-TST-03 and NF-PRC-02 where listed)
Depends on: Batch 4.3

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-4.4.1 | chore | Run coverage per package and report it against the SPEC.md targets | none | none | K-4.3.2 |
| K-4.4.2 | docs | Senior review of the whole Part in a new session, fix Critical and Required findings in one round, update PROGRESS.md | none | none | K-4.4.1 |

## Batch 5.7: Part 5 coverage report and senior review      Services touched: repository root (contracts, scripts, db, workflows, tests/e2e)

Covers: process only (NF-TST-03 and NF-PRC-02 where listed)
Depends on: Batch 5.6

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-5.7.1 | chore | Run coverage per package and report it against the SPEC.md targets | none | none | K-5.6.2 |
| K-5.7.2 | docs | Senior review of the whole Part in a new session, fix Critical and Required findings in one round, update PROGRESS.md | none | none | K-5.7.1 |

## Batch 6.5: Part 6 coverage report and senior review      Services touched: repository root (contracts, scripts, db, workflows, tests/e2e)

Covers: process only (NF-TST-03 and NF-PRC-02 where listed)
Depends on: Batch 6.4

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-6.5.1 | chore | Run coverage per package and report it against the SPEC.md targets | none | none | K-6.4.2 |
| K-6.5.2 | docs | Senior review of the whole Part in a new session, fix Critical and Required findings in one round, update PROGRESS.md | none | none | K-6.5.1 |

## Batch 7.1: End-to-end flows and axe checks in GitHub Actions      Services touched: repository root (contracts, scripts, db, workflows, tests/e2e)

Covers: NF-TST-04, NF-A11Y-05, NF-DOC-04
Depends on: Batch 6.5

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-7.1.1 | test | Feature file and failing tests for End-to-end flows and axe checks in GitHub Actions. | NF-TST-04, NF-A11Y-05, NF-DOC-04 | T-TST-004, T-A11Y-008, T-DOC-006, T-DOC-007 | K-6.5.2 |
| K-7.1.2 | ci | Implement End-to-end flows and axe checks in GitHub Actions so that the tests pass. | NF-TST-04, NF-A11Y-05, NF-DOC-04 | T-TST-004, T-A11Y-008, T-DOC-006, T-DOC-007 | K-7.1.1 |

## Batch 7.2: README proof and final checks      Services touched: repository root (contracts, scripts, db, workflows, tests/e2e)

Covers: process only (NF-TST-03 and NF-PRC-02 where listed)
Depends on: Batch 7.1

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-7.2.1 | test | Feature file and failing tests for README proof and final checks. | none | none | K-7.1.2 |
| K-7.2.2 | docs | Implement README proof and final checks so that the tests pass. | none | none | K-7.2.1 |

## Batch 7.3: Junior review of the whole project      Services touched: repository root (contracts, scripts, db, workflows, tests/e2e)

Covers: process only (NF-TST-03 and NF-PRC-02 where listed)
Depends on: Batch 7.2

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-7.3.1 | chore | Run coverage per package and report it against the SPEC.md targets | none | none | K-7.2.2 |
| K-7.3.2 | docs | Junior review of the whole project in a new session, record findings, update PROGRESS.md | none | none | K-7.3.1 |
