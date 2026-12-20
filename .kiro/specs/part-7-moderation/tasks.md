# Part 7: Moderation with queue page: tasks

Format: FRAMEWORK.md section 2.4. Commit message: `<type>(<scope>): <summary> [K-x.y.z]`. One service per commit. Order inside a batch: feature file, failing tests, implementation, refactor. Ids and checkboxes are the same as in SPEC.md section 2.

## Batch 7.1: Senior review of the Part 6 pull request      Services touched: repo

Depends on: Part 6 pull request open

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-7.1.1 | docs | In a new session run /code-review-and-quality as a senior reviewer on the Part 6 pull request. Label findings Critical, Required, Optional or Nit with file and line. Change no code in this task. | none | none | Part 6 pull request open |
| K-7.1.2 | fix | Fix only Critical and Required findings, one round, one commit per service. Record every unfixed finding in PROGRESS.md. | none | none | K-7.1.1 |

## Batch 7.2: Moderation service      Services touched: moderation

Covers: F-MOD-01..F-MOD-05, NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03, NF-SEC-15, NF-SEC-17
Depends on: Batch 7.1

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-7.2.1 | test | Feature file and failing tests for the moderation service. | F-MOD-01..F-MOD-05, NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03, NF-SEC-15, NF-SEC-17 | T-MOD-001..T-MOD-015, T-OBS-001..T-OBS-006, T-SEC-001..T-SEC-010, T-SEC-020..T-SEC-021, T-SEC-028..T-SEC-029, T-SEC-032..T-SEC-033, T-ZT-001..T-ZT-013, T-DAT-005..T-DAT-007, T-FS-001..T-FS-004, T-COD-001..T-COD-002, T-COD-004 | K-7.1.2 |
| K-7.2.2 | feat | Implement the moderation service so that the tests pass. | F-MOD-01..F-MOD-05, NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03, NF-SEC-15, NF-SEC-17 | T-MOD-001..T-MOD-015, T-OBS-001..T-OBS-006, T-SEC-001..T-SEC-010, T-SEC-020..T-SEC-021, T-SEC-028..T-SEC-029, T-SEC-032..T-SEC-033, T-ZT-001..T-ZT-013, T-DAT-005..T-DAT-007, T-FS-001..T-FS-004, T-COD-001..T-COD-002, T-COD-004 | K-7.2.1 |

## Batch 7.3: Owner services use the real moderation service      Services touched: integration

Covers: NF-FS-01, NF-FS-02
Depends on: Batch 7.2

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-7.3.1 | test | Failing integration tests: a held listing and a held message reach the real queue, a decision publishes or blocks them, and a stopped moderation service leaves them held and resent. | NF-FS-01, NF-FS-02 | T-FS-001..T-FS-004 | K-7.2.2 |
| K-7.3.2 | feat | Switch the real moderation client on in catalog and community configuration, one commit per service, with no code path that skips the queue. | NF-FS-01, NF-FS-02 | T-FS-001..T-FS-004 | K-7.3.1 |

## Batch 7.4: Web moderator queue and decisions      Services touched: web

Covers: F-WEB-10, NF-ZT-11, NF-ST-04
Depends on: Batch 7.2

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-7.4.1 | test | Feature file and failing tests for the moderator queue page, decisions and audit view. | F-WEB-10, NF-ZT-11, NF-ST-04 | T-WEB-023..T-WEB-025, T-ZT-020, T-ST-004 | K-7.2.2 |
| K-7.4.2 | feat | Implement the moderator queue page, decisions and audit view so that the tests pass. | F-WEB-10, NF-ZT-11, NF-ST-04 | T-WEB-023..T-WEB-025, T-ZT-020, T-ST-004 | K-7.4.1 |

## Batch 7.5: Part 7 coverage and scan report      Services touched: repo

Covers: NF-TST-03
Depends on: the other batches of Part 7

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-7.5.1 | chore | Measure coverage per package against the section 11.1 targets, list important untested behaviour, add no test only to raise a number. | NF-TST-03 | T-TST-003 | K-7.4.2 |
| K-7.5.2 | chore | Run npm audit and pip-audit for every package that exists and report the findings. Do not upgrade any package to fix a finding (section 21). | none | none | K-7.5.1 |
| K-7.5.3 | chore | Open the Part 7 pull request with at most 10 lines, update PROGRESS.md, and tick the Part 7 done-when list except the User check lines. | none | none | K-7.5.2 |
