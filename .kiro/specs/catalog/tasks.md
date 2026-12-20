# Catalog: tasks

Format: FRAMEWORK.md section 2.4. Commit message: `<type>(catalog): <summary> [K-x.y.z]`. One service per commit. Order inside a batch: feature file, failing tests, implementation, refactor.

## Batch 2.1: Catalog service      Services touched: catalog

Covers: F-CAT-01..F-CAT-08, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-FS-01, NF-FS-02, NF-OBS-01..NF-OBS-03, NF-DAT-03, NF-COD-01, NF-COD-03
Depends on: Batch 1.5

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-2.1.1 | test | Feature file and failing tests for Catalog service. Includes the pattern tests for NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-ZT-01..NF-ZT-04, NF-ZT-06, NF-DAT-03, NF-COD-01, NF-COD-03 (defined in batch 1.3). | F-CAT-01..F-CAT-08, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-FS-01, NF-FS-02, NF-OBS-01..NF-OBS-03, NF-DAT-03, NF-COD-01, NF-COD-03 | T-CAT-001..T-CAT-024, T-SEC-001..T-SEC-010, T-SEC-020, T-SEC-021, T-ZT-001..T-ZT-013, T-FS-001..T-FS-004, T-OBS-001..T-OBS-006, T-DAT-005..T-DAT-007, T-COD-001, T-COD-002, T-COD-004 | K-1.5.2 |
| K-2.1.2 | feat | Implement Catalog service so that the tests pass. Includes the temporary PublishAllScorer (D-25). | F-CAT-01..F-CAT-08, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-FS-01, NF-FS-02, NF-OBS-01..NF-OBS-03, NF-DAT-03, NF-COD-01, NF-COD-03 | T-CAT-001..T-CAT-024, T-SEC-001..T-SEC-010, T-SEC-020, T-SEC-021, T-ZT-001..T-ZT-013, T-FS-001..T-FS-004, T-OBS-001..T-OBS-006, T-DAT-005..T-DAT-007, T-COD-001, T-COD-002, T-COD-004 | K-2.1.1 |

## Batch 4.2: Catalog wired to trust and moderation, fail-safe      Services touched: catalog

Covers: F-CAT-09
Depends on: Batch 4.1

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-4.2.1 | test | Feature file and failing tests for Catalog wired to trust and moderation, fail-safe. | F-CAT-09 | T-CAT-025..T-CAT-030 | K-4.1.2 |
| K-4.2.2 | feat | Implement Catalog wired to trust and moderation, fail-safe so that the tests pass. Delete PublishAllScorer and wire the trust and moderation clients. | F-CAT-09 | T-CAT-025..T-CAT-030 | K-4.2.1 |
