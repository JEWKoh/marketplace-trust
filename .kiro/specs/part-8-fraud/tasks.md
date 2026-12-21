# Part 8: Fraud scoring added to trust and orders: tasks

Format: FRAMEWORK.md section 2.4. Commit message: `<type>(<scope>): <summary> [K-x.y.z]`. One service per commit. Order inside a batch: feature file, failing tests, implementation, refactor. Ids and checkboxes are the same as in SPEC.md section 2.

## Batch 8.1: Senior review of the Part 7 pull request      Services touched: repo

Depends on: Part 7 pull request open

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-8.1.1 | docs | In a new session run /code-review-and-quality as a senior reviewer on the Part 7 pull request. Label findings Critical, Required, Optional or Nit with file and line. Change no code in this task. | none | none | Part 7 pull request open |
| K-8.1.2 | fix | Fix only Critical and Required findings, one round, one commit per service. Record every unfixed finding in PROGRESS.md. | none | none | K-8.1.1 |

## Batch 8.2: Synthetic orders and fraud model training      Services touched: trust

Covers: F-TRU-12, F-TRU-13
Depends on: Batch 8.1

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-8.2.1 | test | Feature file and failing tests for the synthetic generator, the fraud model and the cost table. | F-TRU-12, F-TRU-13 | T-TRU-030..T-TRU-035 | K-8.1.2 |
| K-8.2.2 | feat | Implement the synthetic generator, the fraud model and the cost table so that the tests pass. | F-TRU-12, F-TRU-13 | T-TRU-030..T-TRU-035 | K-8.2.1 |

## Batch 8.3: Trust fraud scoring endpoint      Services touched: trust

Covers: F-TRU-07
Depends on: Batch 8.2

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-8.3.1 | test | Feature file and failing tests for the order scoring endpoint. | F-TRU-07 | T-TRU-017..T-TRU-019 | K-8.2.2 |
| K-8.3.2 | feat | Implement the order scoring endpoint so that the tests pass. | F-TRU-07 | T-TRU-017..T-TRU-019 | K-8.3.1 |

## Batch 8.4: Orders wired to trust and moderation, fail-safe      Services touched: orders

Covers: F-ORD-06
Depends on: Batch 8.3

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-8.4.1 | test | Feature file and failing tests for trust scoring and the fail-safe path; delete the PublishAllScorer. | F-ORD-06 | T-ORD-015..T-ORD-019 | K-8.3.2 |
| K-8.4.2 | feat | Implement trust scoring and the fail-safe path; delete the PublishAllScorer so that the tests pass. | F-ORD-06 | T-ORD-015..T-ORD-019 | K-8.4.1 |

## Batch 8.5: Web held orders and moderator order items      Services touched: web

Covers: F-WEB-22
Depends on: Batch 8.4

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-8.5.1 | test | Feature file and failing tests for the Under review display and order items in the queue. | F-WEB-22 | T-WEB-051..T-WEB-052 | K-8.4.2 |
| K-8.5.2 | feat | Implement the Under review display and order items in the queue so that the tests pass. | F-WEB-22 | T-WEB-051..T-WEB-052 | K-8.5.1 |

## Batch 8.6: Part 8 coverage and scan report      Services touched: repo

Covers: NF-TST-03
Depends on: the other batches of Part 8

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-8.6.1 | chore | Measure coverage per package against the section 11.1 targets, list important untested behaviour, add no test only to raise a number. | NF-TST-03 | T-TST-003 | K-8.5.2 |
| K-8.6.2 | chore | Run npm audit and pip-audit for every package that exists and report the findings. Do not upgrade any package to fix a finding (section 21). | none | none | K-8.6.1 |
| K-8.6.3 | chore | Open the Part 8 pull request with at most 10 lines, update PROGRESS.md, and tick the Part 8 done-when list except the User check lines. | none | none | K-8.6.2 |

## Batch 8.7: Fraud model as a depth-limited decision tree (D-93)      Services touched: trust (and repo-level contracts and documents)

Covers: F-TRU-13, F-TRU-08
Depends on: Batch 8.6

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-8.7.1 | docs | Requirement lines R4 and R5 of F-TRU-13, test IDs T-TRU-036 and T-TRU-037, section 9 table row, and this batch. | F-TRU-13 | none | K-8.6.3 |
| K-8.7.2 | test | Contract examples for the `model` part of the fraud report in metrics.json (failing). | F-TRU-13 | T-CON-001 | K-8.7.1 |
| K-8.7.3 | feat | Contract schemas (Zod and pydantic) for the `model` part so that the examples pass. | F-TRU-13 | T-CON-001 | K-8.7.2 |
| K-8.7.4 | test | Feature scenarios and failing tests for the tree model, its file checks (including a malformed tree), the parity on every test row and the bounded score. | F-TRU-13, F-TRU-08 | T-TRU-020, T-TRU-022, T-TRU-036, T-TRU-037 | K-8.7.3 |
| K-8.7.5 | feat | Train, export and score the decision tree; regenerate fraud.json and the `fraud` key of metrics.json. | F-TRU-13, F-TRU-08 | T-TRU-020, T-TRU-022, T-TRU-036, T-TRU-037 | K-8.7.4 |
| K-8.7.6 | docs | D-93, README numbers and Limitations, PROGRESS.md, tick the batch. | none | none | K-8.7.5 |

## Batch 8.8: Synthetic orders enlarged to 200000 (D-94)      Services touched: trust (and repo-level documents)

Covers: F-TRU-12, F-TRU-13
Depends on: Batch 8.7

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-8.8.1 | test | Fraud tests expect 200000 orders and a 120000, 40000, 40000 split (failing). | F-TRU-12, F-TRU-13 | T-TRU-030, T-TRU-031, T-TRU-022 | K-8.7.6 |
| K-8.8.2 | feat | Set the order count to 200000; regenerate fraud.json and the `fraud` key of metrics.json. | F-TRU-12, F-TRU-13 | T-TRU-030, T-TRU-022, T-TRU-036 | K-8.8.1 |
| K-8.8.3 | docs | D-94, DATA.md, README numbers, PROGRESS.md, tick the batch. | none | none | K-8.8.2 |
