# Moderation: tasks

Format: FRAMEWORK.md section 2.4. Commit message: `<type>(moderation): <summary> [K-x.y.z]`. One service per commit. Order inside a batch: feature file, failing tests, implementation, refactor.

## Batch 4.1: Moderation service      Services touched: moderation

Covers: F-MOD-01..F-MOD-05, NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03
Depends on: Batch 3.4

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-4.1.1 | test | Feature file and failing tests for Moderation service. Includes the pattern tests for NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03 (defined in batch 1.3). | F-MOD-01..F-MOD-05, NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03 | T-MOD-001..T-MOD-015, T-OBS-001..T-OBS-006, T-SEC-001..T-SEC-010, T-SEC-020, T-SEC-021, T-ZT-001..T-ZT-013, T-DAT-005..T-DAT-007, T-FS-001..T-FS-004, T-COD-001, T-COD-002, T-COD-004 | K-3.4.2 |
| K-4.1.2 | feat | Implement Moderation service so that the tests pass. | F-MOD-01..F-MOD-05, NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03 | T-MOD-001..T-MOD-015, T-OBS-001..T-OBS-006, T-SEC-001..T-SEC-010, T-SEC-020, T-SEC-021, T-ZT-001..T-ZT-013, T-DAT-005..T-DAT-007, T-FS-001..T-FS-004, T-COD-001, T-COD-002, T-COD-004 | K-4.1.1 |
