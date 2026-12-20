# Part 3: Catalog with browse, search and product pages: tasks

Format: FRAMEWORK.md section 2.4. Commit message: `<type>(<scope>): <summary> [K-x.y.z]`. One service per commit. Order inside a batch: feature file, failing tests, implementation, refactor. Ids are the same as in SPEC.md section 2. The checkboxes are only in SPEC.md section 2.

## Batch 3.1: Senior review of the Part 2 pull request      Services touched: repo

Depends on: Part 2 pull request open

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-3.1.1 | docs | In a new session run /code-review-and-quality as a senior reviewer on the Part 2 pull request. Label findings Critical, Required, Optional or Nit with file and line. Change no code in this task. | none | none | Part 2 pull request open |
| K-3.1.2 | fix | Fix only Critical and Required findings, one round, one commit per service. Record every unfixed finding in PROGRESS.md. | none | none | K-3.1.1 |

## Batch 3.2: Catalog service      Services touched: catalog

Covers: F-CAT-01..F-CAT-08, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-FS-01, NF-FS-02, NF-OBS-01..NF-OBS-03, NF-DAT-03, NF-COD-01, NF-COD-03, NF-SEC-15, NF-SEC-17
Depends on: Batch 3.1

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-3.2.1 | test | Feature file and failing tests for the catalog service with the temporary PublishAllScorer. | F-CAT-01..F-CAT-08, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-FS-01, NF-FS-02, NF-OBS-01..NF-OBS-03, NF-DAT-03, NF-COD-01, NF-COD-03, NF-SEC-15, NF-SEC-17 | T-CAT-001..T-CAT-024, T-SEC-001..T-SEC-010, T-SEC-020..T-SEC-021, T-SEC-028..T-SEC-029, T-SEC-032..T-SEC-033, T-ZT-001..T-ZT-013, T-FS-001..T-FS-004, T-OBS-001..T-OBS-006, T-DAT-005..T-DAT-007, T-COD-001..T-COD-002, T-COD-004 | K-3.1.2 |
| K-3.2.2 | feat | Implement the catalog service with the temporary PublishAllScorer so that the tests pass. | F-CAT-01..F-CAT-08, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-FS-01, NF-FS-02, NF-OBS-01..NF-OBS-03, NF-DAT-03, NF-COD-01, NF-COD-03, NF-SEC-15, NF-SEC-17 | T-CAT-001..T-CAT-024, T-SEC-001..T-SEC-010, T-SEC-020..T-SEC-021, T-SEC-028..T-SEC-029, T-SEC-032..T-SEC-033, T-ZT-001..T-ZT-013, T-FS-001..T-FS-004, T-OBS-001..T-OBS-006, T-DAT-005..T-DAT-007, T-COD-001..T-COD-002, T-COD-004 | K-3.2.1 |

## Batch 3.3: Web listing pages, sell page and dashboard listings      Services touched: web

Covers: F-WEB-03..F-WEB-08, F-WEB-21, NF-ST-05
Depends on: Batch 3.2

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-3.3.1 | test | Feature file and failing tests for the home, search, product, seller profile, sell and dashboard pages. | F-WEB-03..F-WEB-08, F-WEB-21, NF-ST-05 | T-WEB-007..T-WEB-020, T-WEB-048..T-WEB-050, T-ST-005 | K-3.2.2 |
| K-3.3.2 | feat | Implement the home, search, product, seller profile, sell and dashboard pages so that the tests pass. | F-WEB-03..F-WEB-08, F-WEB-21, NF-ST-05 | T-WEB-007..T-WEB-020, T-WEB-048..T-WEB-050, T-ST-005 | K-3.3.1 |

## Batch 3.4: Part 3 coverage and scan report      Services touched: repo

Covers: NF-TST-03
Depends on: the other batches of Part 3

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-3.4.1 | chore | Measure coverage per package against the section 11.1 targets, list important untested behaviour, add no test only to raise a number. | NF-TST-03 | T-TST-003 | K-3.3.2 |
| K-3.4.2 | chore | Run npm audit and pip-audit for every package that exists and report the findings. Do not upgrade any package to fix a finding (section 21). | none | none | K-3.4.1 |
| K-3.4.3 | chore | Open the Part 3 pull request with at most 10 lines, update PROGRESS.md, and tick the Part 3 done-when list except the User check lines. | none | none | K-3.4.2 |
