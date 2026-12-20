# PROGRESS.md

Replace lines, never append. 25 lines or fewer (NF-DOC-03, NF-DOC-06).
Last completed Part: Part 4 (orders) is built and reviewed (D-62). Part 5 (trust) is in progress. The dataset gate passed (owner ran `datasets-check` on 2026-12-21, all four rows ok, DATA.md).
Branch: `part-5-training`. Pull request: not opened yet. Batches 5.2 (pipeline, `train.yml`, D-64), 5.3 (text scoring API, `trust/src`, D-65), 5.4 (red-team list and report, D-66), 5.5 (catalog wired to trust and moderation, D-67) and 5.6 (web status words, polling a pending listing every 5 seconds through `GET /api/listings/[id]`) are done: K-5.2.1 to K-5.6.2. Next: batch 5.7 (coverage report). The red-team report `trust/redteam/report.fixture.md` is measured on a fixture model, not the real one; the real report is not generated yet.
Ran locally (Python 3.11.15, numpy 2.4.6, scikit-learn 1.9.1, scipy 1.17.1, fastapi 0.168.0, pydantic 2.14.4; the scikit-learn pins need 3.12): `trust/tests` and `tests/unit` pytest, 197 pass, parity on fixture models within 0.000001. Ran only in Actions, never yet: real download, checksum check, `train.yml`, Python 3.12 with scikit-learn 1.10.0, parity on the real models (none exist yet, `trust/models` is empty, the service refuses to start without them).
Next step: run `train.yml` by hand with `record_checksums`, check the files, record the sha256 lines in DATA.md section 8 (none exist, a normal run stops). Then run it normally. Not verified: dataset URLs in `trust/training/datasets.py`.

Open problems: tests that only GitHub Actions can run (`ci.yml` has never run):
- PostgreSQL: db-roles, identity, catalog, orders `tests/integration/database.test.ts` (catalog and orders SQL ran only on PGlite; the new catalog `listUnqueued` and `markQueued` SQL never ran on a real server). Playwright: all `tests/e2e` specs.
- Unticked for that reason: K-3.4.3, K-4.4.2, K-4.4.3, two Part 4 done-when items and earlier Part 1 to 3 ones.
- `npm run test:python` fails here: pydantic is not installed and cannot be installed (read-only file system).

Unfixed review findings. Part 4 (D-62, no Critical or Required), Optional: `orders/src/services/order-service.ts:114-124,161-165` failed status change leaves order pending; `orders/src/repositories/service-call.ts:57` no body cap; `pg-order-repository.ts:109,173` ROLLBACK hides first error; `web/src/server/order-routes.ts:50-66` cart price proxy has no own limit (check); `CartView.tsx:93` checkout shows no total. Limitation (D-60): catalog internal listing has no `archived` field, so archived listings can be ordered.
Part 3 (D-59), Optional: `catalog-service.ts:497-505` edit leaves listing pending on DB failure; `pg-listing-repository.ts:193-195` ROLLBACK hides first error; no body size cap in `catalog/src/repositories/service-call.ts:261` and `web/src/server/clients/service-call.ts:270`; `catalog/src/routes/app.ts:290-293` asks identity before token check. Nit `web/.../service-call.ts:196-197`, `search-params.ts` comma expressions.
Parts 1 and 2 Optional: web size cap, `web.ts:6` throws on invalid WEB_ORIGIN, `account-routes.ts:37` last X-Forwarded-For entry, identity attempt limit after validation, no SIGTERM in identity, whole Cookie header forwarded, global turbopack alias, no test for the identity pool error listener.

Decisions: D-62 review of Part 4, D-63 dataset re-check, D-64 training pipeline, D-65 trust service, D-66 red-team list, D-67 catalog wiring.
Verified here: `npm run check`, `npm run test:unit` (106 tests), web `npm run typecheck`, `npm run lint`, `npm test` (268 tests). Playwright e2e runs only in GitHub Actions. Python tests ran in a venv under `/projects/sandbox`. Not run: workflows, script against the real sites.
