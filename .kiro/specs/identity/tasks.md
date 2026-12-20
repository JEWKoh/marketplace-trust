# Identity: tasks

Format: FRAMEWORK.md section 2.4. Commit message: `<type>(identity): <summary> [K-x.y.z]`. One service per commit. Order inside a batch: feature file, failing tests, implementation, refactor.

## Batch 1.3: Identity service      Services touched: identity

Covers: F-IDN-01..F-IDN-07, NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-07, NF-SEC-12, NF-ZT-01..NF-ZT-04, NF-ZT-06, NF-DAT-03, NF-COD-01, NF-COD-03
Depends on: Batch 1.2

| Task | Commit type | Description | F-IDs | T-IDs | Depends on |
|---|---|---|---|---|---|
| K-1.3.1 | test | Feature file and failing tests for Identity service. | F-IDN-01..F-IDN-07, NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-07, NF-SEC-12, NF-ZT-01..NF-ZT-04, NF-ZT-06, NF-DAT-03, NF-COD-01, NF-COD-03 | T-IDN-001..T-IDN-020, T-OBS-001..T-OBS-006, T-SEC-001..T-SEC-010, T-SEC-013, T-SEC-022, T-SEC-023, T-ZT-001..T-ZT-008, T-ZT-011..T-ZT-013, T-DAT-005..T-DAT-007, T-COD-001, T-COD-002, T-COD-004 | K-1.2.2 |
| K-1.3.2 | feat | Implement Identity service so that the tests pass. First generate the Better Auth schema with its CLI, review it and commit it as migration 001. | F-IDN-01..F-IDN-07, NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-07, NF-SEC-12, NF-ZT-01..NF-ZT-04, NF-ZT-06, NF-DAT-03, NF-COD-01, NF-COD-03 | T-IDN-001..T-IDN-020, T-OBS-001..T-OBS-006, T-SEC-001..T-SEC-010, T-SEC-013, T-SEC-022, T-SEC-023, T-ZT-001..T-ZT-008, T-ZT-011..T-ZT-013, T-DAT-005..T-DAT-007, T-COD-001, T-COD-002, T-COD-004 | K-1.3.1 |
