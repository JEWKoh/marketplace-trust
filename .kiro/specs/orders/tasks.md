# Orders: tasks

Format: FRAMEWORK.md section 2.4. Commit message: `<type>(orders): <summary> [K-x.y.z]`. One service per commit. Order inside a batch: feature file, failing tests, implementation, refactor.

## Batch 5.3: Orders service (no fraud scoring yet)      Services touched: orders

Covers: F-ORD-01..F-ORD-05, F-ORD-07, NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03
Depends on: Batch 5.2

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-5.3.1 | test | Feature file and failing tests for Orders service (no fraud scoring yet). Includes the pattern tests for NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03 (defined in batch 1.3). | F-ORD-01..F-ORD-05, F-ORD-07, NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03 | T-ORD-001..T-ORD-014, T-ORD-020, T-ORD-021, T-OBS-001..T-OBS-006, T-SEC-001..T-SEC-010, T-SEC-020, T-SEC-021, T-ZT-001..T-ZT-013, T-DAT-005..T-DAT-007, T-FS-001..T-FS-004, T-COD-001, T-COD-002, T-COD-004 | K-5.2.2 |
| K-5.3.2 | feat | Implement Orders service (no fraud scoring yet) so that the tests pass. Includes the temporary PublishAllScorer (D-25). | F-ORD-01..F-ORD-05, F-ORD-07, NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03 | T-ORD-001..T-ORD-014, T-ORD-020, T-ORD-021, T-OBS-001..T-OBS-006, T-SEC-001..T-SEC-010, T-SEC-020, T-SEC-021, T-ZT-001..T-ZT-013, T-DAT-005..T-DAT-007, T-FS-001..T-FS-004, T-COD-001, T-COD-002, T-COD-004 | K-5.3.1 |

## Batch 6.3: Orders wired to trust and moderation, fail-safe      Services touched: orders

Covers: F-ORD-06
Depends on: Batch 6.2

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-6.3.1 | test | Feature file and failing tests for Orders wired to trust and moderation, fail-safe. | F-ORD-06 | T-ORD-015..T-ORD-019 | K-6.2.2 |
| K-6.3.2 | feat | Implement Orders wired to trust and moderation, fail-safe so that the tests pass. Delete PublishAllScorer and wire the trust and moderation clients. | F-ORD-06 | T-ORD-015..T-ORD-019 | K-6.3.1 |
