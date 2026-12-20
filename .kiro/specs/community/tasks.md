# Community: tasks

Format: FRAMEWORK.md section 2.4. Commit message: `<type>(community): <summary> [K-x.y.z]`. One service per commit. Order inside a batch: feature file, failing tests, implementation, refactor.

## Batch 5.1: Community messages      Services touched: community

Covers: F-COM-01..F-COM-03, F-COM-10, NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03
Depends on: Batch 4.4

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-5.1.1 | test | Feature file and failing tests for Community messages. Includes the pattern tests for NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03 (defined in batch 1.3). | F-COM-01..F-COM-03, F-COM-10, NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03 | T-COM-001..T-COM-013, T-COM-032, T-COM-033, T-OBS-001..T-OBS-006, T-SEC-001..T-SEC-010, T-SEC-020, T-SEC-021, T-ZT-001..T-ZT-013, T-DAT-005..T-DAT-007, T-FS-001..T-FS-004, T-COD-001, T-COD-002, T-COD-004 | K-4.4.2 |
| K-5.1.2 | feat | Implement Community messages so that the tests pass. | F-COM-01..F-COM-03, F-COM-10, NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03 | T-COM-001..T-COM-013, T-COM-032, T-COM-033, T-OBS-001..T-OBS-006, T-SEC-001..T-SEC-010, T-SEC-020, T-SEC-021, T-ZT-001..T-ZT-013, T-DAT-005..T-DAT-007, T-FS-001..T-FS-004, T-COD-001, T-COD-002, T-COD-004 | K-5.1.1 |

## Batch 5.5: Community product reviews and sentiment      Services touched: community

Covers: F-COM-04..F-COM-09, F-COM-11
Depends on: Batch 5.4

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-5.5.1 | test | Feature file and failing tests for Community product reviews and sentiment. | F-COM-04..F-COM-09, F-COM-11 | T-COM-014..T-COM-031, T-COM-034, T-COM-035 | K-5.4.2 |
| K-5.5.2 | feat | Implement Community product reviews and sentiment so that the tests pass. | F-COM-04..F-COM-09, F-COM-11 | T-COM-014..T-COM-031, T-COM-034, T-COM-035 | K-5.5.1 |
