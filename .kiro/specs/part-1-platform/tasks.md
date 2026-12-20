# Part 1: Platform skeleton: tasks

Format: FRAMEWORK.md section 2.4. Commit message: `<type>(<scope>): <summary> [K-x.y.z]`. One service per commit. Order inside a batch: feature file, failing tests, implementation, refactor. Ids and checkboxes are the same as in SPEC.md section 2.

## Batch 1.1: Repository skeleton, contracts and check scripts      Services touched: platform

Covers: NF-TST-01, NF-TST-02, NF-CON-01, NF-COD-02, NF-A11Y-01, NF-LIC-01, NF-LIC-03, NF-DOC-01..NF-DOC-03, NF-PRC-01, NF-ARC-01, NF-ARC-02, NF-AUT-01..NF-AUT-03, NF-SEC-13, NF-SEC-14, NF-A11Y-08, NF-DOC-06
Depends on: none

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-1.1.1 | test | Feature file and failing tests for the repository skeleton, contracts and check scripts. | NF-TST-01, NF-TST-02, NF-CON-01, NF-COD-02, NF-A11Y-01, NF-LIC-01, NF-LIC-03, NF-DOC-01..NF-DOC-03, NF-PRC-01, NF-ARC-01, NF-ARC-02, NF-AUT-01..NF-AUT-03, NF-SEC-13, NF-SEC-14, NF-A11Y-08, NF-DOC-06 | T-TST-001..T-TST-002, T-CON-001..T-CON-003, T-COD-003, T-A11Y-001..T-A11Y-002, T-A11Y-012, T-A11Y-014, T-LIC-001..T-LIC-003, T-LIC-005..T-LIC-006, T-DOC-001..T-DOC-005, T-DOC-010..T-DOC-011, T-PRC-001, T-ARC-001..T-ARC-005, T-AUT-001..T-AUT-005, T-SEC-024..T-SEC-027 | none |
| K-1.1.2 | feat | Implement the repository skeleton, contracts and check scripts so that the tests pass. | NF-TST-01, NF-TST-02, NF-CON-01, NF-COD-02, NF-A11Y-01, NF-LIC-01, NF-LIC-03, NF-DOC-01..NF-DOC-03, NF-PRC-01, NF-ARC-01, NF-ARC-02, NF-AUT-01..NF-AUT-03, NF-SEC-13, NF-SEC-14, NF-A11Y-08, NF-DOC-06 | T-TST-001..T-TST-002, T-CON-001..T-CON-003, T-COD-003, T-A11Y-001..T-A11Y-002, T-A11Y-012, T-A11Y-014, T-LIC-001..T-LIC-003, T-LIC-005..T-LIC-006, T-DOC-001..T-DOC-005, T-DOC-010..T-DOC-011, T-PRC-001, T-ARC-001..T-ARC-005, T-AUT-001..T-AUT-005, T-SEC-024..T-SEC-027 | K-1.1.1 |

## Batch 1.2: CI workflows, PostgreSQL schemas and roles      Services touched: platform

Covers: NF-SEC-09, NF-ZT-07, NF-DAT-01, NF-DAT-02, NF-LIC-02, NF-CI-01, NF-CI-02, NF-SEC-16
Depends on: Batch 1.1

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-1.2.1 | test | Feature file and failing tests for the CI workflows, schemas and roles. | NF-SEC-09, NF-ZT-07, NF-DAT-01, NF-DAT-02, NF-LIC-02, NF-CI-01, NF-CI-02, NF-SEC-16 | T-SEC-016..T-SEC-017, T-SEC-030..T-SEC-031, T-ZT-014..T-ZT-015, T-DAT-001..T-DAT-004, T-LIC-004, T-CI-001..T-CI-003 | K-1.1.2 |
| K-1.2.2 | feat | Implement the CI workflows, schemas and roles so that the tests pass. | NF-SEC-09, NF-ZT-07, NF-DAT-01, NF-DAT-02, NF-LIC-02, NF-CI-01, NF-CI-02, NF-SEC-16 | T-SEC-016..T-SEC-017, T-SEC-030..T-SEC-031, T-ZT-014..T-ZT-015, T-DAT-001..T-DAT-004, T-LIC-004, T-CI-001..T-CI-003 | K-1.2.1 |

## Batch 1.3: Web shell, shared UI, state and MarketplaceClient      Services touched: web

Covers: F-WEB-01, F-WEB-09, F-WEB-20, NF-SEC-06, NF-SEC-08, NF-ZT-08..NF-ZT-10, NF-ST-01, NF-A11Y-02..NF-A11Y-04, NF-CLI-01, NF-A11Y-06, NF-A11Y-07
Depends on: Batch 1.2

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-1.3.1 | test | Feature file and failing tests for the web shell, the MarketplaceClient interface and its fake. | F-WEB-01, F-WEB-09, F-WEB-20, NF-SEC-06, NF-SEC-08, NF-ZT-08..NF-ZT-10, NF-ST-01, NF-A11Y-02..NF-A11Y-04, NF-CLI-01, NF-A11Y-06, NF-A11Y-07 | T-WEB-001..T-WEB-003, T-WEB-021..T-WEB-022, T-WEB-046..T-WEB-047, T-SEC-011..T-SEC-012, T-SEC-014..T-SEC-015, T-ZT-016..T-ZT-019, T-ST-001, T-A11Y-003..T-A11Y-007, T-A11Y-009..T-A11Y-011, T-A11Y-013, T-CLI-001..T-CLI-002 | K-1.2.2 |
| K-1.3.2 | feat | Implement the web shell, the MarketplaceClient interface and its fake so that the tests pass. | F-WEB-01, F-WEB-09, F-WEB-20, NF-SEC-06, NF-SEC-08, NF-ZT-08..NF-ZT-10, NF-ST-01, NF-A11Y-02..NF-A11Y-04, NF-CLI-01, NF-A11Y-06, NF-A11Y-07 | T-WEB-001..T-WEB-003, T-WEB-021..T-WEB-022, T-WEB-046..T-WEB-047, T-SEC-011..T-SEC-012, T-SEC-014..T-SEC-015, T-ZT-016..T-ZT-019, T-ST-001, T-A11Y-003..T-A11Y-007, T-A11Y-009..T-A11Y-011, T-A11Y-013, T-CLI-001..T-CLI-002 | K-1.3.1 |

## Batch 1.4: Part 1 coverage and scan report      Services touched: repo

Covers: NF-TST-03
Depends on: the other batches of Part 1

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-1.4.1 | chore | Measure coverage per package against the section 11.1 targets, list important untested behaviour, add no test only to raise a number. | NF-TST-03 | T-TST-003 | K-1.3.2 |
| K-1.4.2 | chore | Run npm audit and pip-audit for every package that exists and report the findings. Do not upgrade any package to fix a finding (section 21). | none | none | K-1.4.1 |
| K-1.4.3 | chore | Open the Part 1 pull request with at most 10 lines, update PROGRESS.md, and tick the Part 1 done-when list except the User check lines. | none | none | K-1.4.2 |
