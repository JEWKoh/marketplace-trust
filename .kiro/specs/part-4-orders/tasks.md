# Part 4: Orders with cart and fake checkout: tasks

Format: FRAMEWORK.md section 2.4. Commit message: `<type>(<scope>): <summary> [K-x.y.z]`. One service per commit. Order inside a batch: feature file, failing tests, implementation, refactor. Ids are the same as in SPEC.md section 2. The checkboxes are only in SPEC.md section 2.

## Batch 4.1: Senior review of the Part 3 pull request      Services touched: repo

Depends on: Part 3 pull request open

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-4.1.1 | docs | In a new session run /code-review-and-quality as a senior reviewer on the Part 3 pull request. Label findings Critical, Required, Optional or Nit with file and line. Change no code in this task. | none | none | Part 3 pull request open |
| K-4.1.2 | fix | Fix only Critical and Required findings, one round, one commit per service. Record every unfixed finding in PROGRESS.md. | none | none | K-4.1.1 |

## Batch 4.2: Orders service (no fraud scoring yet)      Services touched: orders

Covers: F-ORD-01..F-ORD-05, F-ORD-07, NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03, NF-SEC-15, NF-SEC-17
Depends on: Batch 4.1

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-4.2.1 | test | Feature file and failing tests for the orders service. | F-ORD-01..F-ORD-05, F-ORD-07, NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03, NF-SEC-15, NF-SEC-17 | T-ORD-001..T-ORD-014, T-ORD-020..T-ORD-021, T-OBS-001..T-OBS-006, T-SEC-001..T-SEC-010, T-SEC-020..T-SEC-021, T-SEC-028..T-SEC-029, T-SEC-032..T-SEC-033, T-ZT-001..T-ZT-013, T-DAT-005..T-DAT-007, T-FS-001..T-FS-004, T-COD-001..T-COD-002, T-COD-004 | K-4.1.2 |
| K-4.2.2 | feat | Implement the orders service so that the tests pass. | F-ORD-01..F-ORD-05, F-ORD-07, NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03, NF-SEC-15, NF-SEC-17 | T-ORD-001..T-ORD-014, T-ORD-020..T-ORD-021, T-OBS-001..T-OBS-006, T-SEC-001..T-SEC-010, T-SEC-020..T-SEC-021, T-SEC-028..T-SEC-029, T-SEC-032..T-SEC-033, T-ZT-001..T-ZT-013, T-DAT-005..T-DAT-007, T-FS-001..T-FS-004, T-COD-001..T-COD-002, T-COD-004 | K-4.2.1 |

## Batch 4.3: Web cart, checkout, order history and seller orders      Services touched: web

Covers: F-WEB-13..F-WEB-16, NF-ST-03
Depends on: Batch 4.2

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-4.3.1 | test | Feature file and failing tests for the cart, checkout, confirmation, history and seller orders pages. | F-WEB-13..F-WEB-16, NF-ST-03 | T-WEB-031..T-WEB-038, T-ST-003 | K-4.2.2 |
| K-4.3.2 | feat | Implement the cart, checkout, confirmation, history and seller orders pages so that the tests pass. | F-WEB-13..F-WEB-16, NF-ST-03 | T-WEB-031..T-WEB-038, T-ST-003 | K-4.3.1 |

## Batch 4.4: Part 4 coverage and scan report      Services touched: repo

Covers: NF-TST-03
Depends on: the other batches of Part 4

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-4.4.1 | chore | Measure coverage per package against the section 11.1 targets, list important untested behaviour, add no test only to raise a number. | NF-TST-03 | T-TST-003 | K-4.3.2 |
| K-4.4.2 | chore | Run npm audit and pip-audit for every package that exists and report the findings. Do not upgrade any package to fix a finding (section 21). | none | none | K-4.4.1 |
| K-4.4.3 | chore | Open the Part 4 pull request with at most 10 lines, update PROGRESS.md, and tick the Part 4 done-when list except the User check lines. | none | none | K-4.4.2 |
