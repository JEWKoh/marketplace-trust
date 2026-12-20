# Web: tasks

Format: FRAMEWORK.md section 2.4. Commit message: `<type>(web): <summary> [K-x.y.z]`. One service per commit. Order inside a batch: feature file, failing tests, implementation, refactor.

## Batch 1.4: Web shell, sign in and sign up      Services touched: web

Covers: F-WEB-01, F-WEB-02, F-WEB-09, F-WEB-20, NF-SEC-06, NF-SEC-08, NF-ZT-08..NF-ZT-10, NF-ST-01, NF-A11Y-02..NF-A11Y-04
Depends on: Batch 1.3

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-1.4.1 | test | Feature file and failing tests for Web shell, sign in and sign up. | F-WEB-01, F-WEB-02, F-WEB-09, F-WEB-20, NF-SEC-06, NF-SEC-08, NF-ZT-08..NF-ZT-10, NF-ST-01, NF-A11Y-02..NF-A11Y-04 | T-WEB-001..T-WEB-006, T-WEB-021, T-WEB-022, T-WEB-046, T-WEB-047, T-SEC-011, T-SEC-012, T-SEC-014, T-SEC-015, T-ZT-016..T-ZT-019, T-ST-001, T-A11Y-003..T-A11Y-007 | K-1.3.2 |
| K-1.4.2 | feat | Implement Web shell, sign in and sign up so that the tests pass. First read the installed Next.js version documentation for proxy and Origin handling. | F-WEB-01, F-WEB-02, F-WEB-09, F-WEB-20, NF-SEC-06, NF-SEC-08, NF-ZT-08..NF-ZT-10, NF-ST-01, NF-A11Y-02..NF-A11Y-04 | T-WEB-001..T-WEB-006, T-WEB-021, T-WEB-022, T-WEB-046, T-WEB-047, T-SEC-011, T-SEC-012, T-SEC-014, T-SEC-015, T-ZT-016..T-ZT-019, T-ST-001, T-A11Y-003..T-A11Y-007 | K-1.4.1 |

## Batch 2.2: Web listing pages, sell page and dashboard listings      Services touched: web

Covers: F-WEB-03..F-WEB-08, F-WEB-21, NF-ST-05
Depends on: Batch 2.1

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-2.2.1 | test | Feature file and failing tests for Web listing pages, sell page and dashboard listings. | F-WEB-03..F-WEB-08, F-WEB-21, NF-ST-05 | T-WEB-007..T-WEB-020, T-WEB-048..T-WEB-050, T-ST-005 | K-2.1.2 |
| K-2.2.2 | feat | Implement Web listing pages, sell page and dashboard listings so that the tests pass. | F-WEB-03..F-WEB-08, F-WEB-21, NF-ST-05 | T-WEB-007..T-WEB-020, T-WEB-048..T-WEB-050, T-ST-005 | K-2.2.1 |

## Batch 4.3: Web moderator queue and status words      Services touched: web

Covers: F-WEB-10, F-WEB-11, NF-ZT-11, NF-ST-02, NF-ST-04
Depends on: Batch 4.2

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-4.3.1 | test | Feature file and failing tests for Web moderator queue and status words. | F-WEB-10, F-WEB-11, NF-ZT-11, NF-ST-02, NF-ST-04 | T-WEB-023..T-WEB-027, T-ZT-020, T-ST-002, T-ST-004 | K-4.2.2 |
| K-4.3.2 | feat | Implement Web moderator queue and status words so that the tests pass. | F-WEB-10, F-WEB-11, NF-ZT-11, NF-ST-02, NF-ST-04 | T-WEB-023..T-WEB-027, T-ZT-020, T-ST-002, T-ST-004 | K-4.3.1 |

## Batch 5.2: Web inbox and message seller      Services touched: web

Covers: F-WEB-12
Depends on: Batch 5.1

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-5.2.1 | test | Feature file and failing tests for Web inbox and message seller. | F-WEB-12 | T-WEB-028..T-WEB-030 | K-5.1.2 |
| K-5.2.2 | feat | Implement Web inbox and message seller so that the tests pass. | F-WEB-12 | T-WEB-028..T-WEB-030 | K-5.2.1 |

## Batch 5.4: Web cart, checkout and order history      Services touched: web

Covers: F-WEB-13..F-WEB-16, NF-ST-03
Depends on: Batch 5.3

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-5.4.1 | test | Feature file and failing tests for Web cart, checkout and order history. | F-WEB-13..F-WEB-16, NF-ST-03 | T-WEB-031..T-WEB-038, T-ST-003 | K-5.3.2 |
| K-5.4.2 | feat | Implement Web cart, checkout and order history so that the tests pass. | F-WEB-13..F-WEB-16, NF-ST-03 | T-WEB-031..T-WEB-038, T-ST-003 | K-5.4.1 |

## Batch 5.6: Web reviews, sentiment summaries and seller trend      Services touched: web

Covers: F-WEB-17..F-WEB-19
Depends on: Batch 5.5

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-5.6.1 | test | Feature file and failing tests for Web reviews, sentiment summaries and seller trend. | F-WEB-17..F-WEB-19 | T-WEB-039..T-WEB-045 | K-5.5.2 |
| K-5.6.2 | feat | Implement Web reviews, sentiment summaries and seller trend so that the tests pass. | F-WEB-17..F-WEB-19 | T-WEB-039..T-WEB-045 | K-5.6.1 |

## Batch 6.4: Web held orders and moderator order items      Services touched: web

Covers: F-WEB-22
Depends on: Batch 6.3

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-6.4.1 | test | Feature file and failing tests for Web held orders and moderator order items. | F-WEB-22 | T-WEB-051, T-WEB-052 | K-6.3.2 |
| K-6.4.2 | feat | Implement Web held orders and moderator order items so that the tests pass. | F-WEB-22 | T-WEB-051, T-WEB-052 | K-6.4.1 |
