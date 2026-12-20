# PROGRESS.md

Replace lines, never append. 25 lines or fewer (NF-DOC-03, NF-DOC-06).
Branch: `part-5-uci-fix` (UCI licence from the page, K-5.2.1). Pull request: number pending owner (not opened from the sandbox).
HARD STOP: `datasets-check.yml` ran by hand on main after the first fix. Three rows were ok (deepset, amazon_polarity, civil_comments). uci/228 rows and source were ok, but the UCI API (`/api/dataset?id=228`) has no licence field. This pull request reads the licence from the page HTML (`parseUciPageLicence`) for uci/228 only. Whether the sentence is in the raw HTML is unverified: if not, the row stays DIFF and prints the HTML length and whether "CC BY" appears. Part 5 is still not built. K-5.2.1 is unticked.
Next step: merge this pull request, run `datasets-check.yml` again by hand and read the table (and any "licence missing" line). Build batch 5.2 only if all four rows are ok. If a licence differs, decide DATA.md and D-16 again.
HARD STOP: `datasets-check.yml` ran once by hand on main. Rows and source URLs were ok for all 4 datasets. The licence was "none" for fancyzhx/amazon_polarity and uci/228, so the script read the wrong place. This pull request changes how `scripts/check-datasets.mjs` reads the licence (and prints key names when it is missing). The real responses are still unverified. K-5.2.1 is unticked.
Next step: merge this pull request, run `datasets-check.yml` again by hand and read the table (and any "licence missing" line). Build batch 5.2 only if all four rows are ok. If a licence differs, decide DATA.md and D-16 again.

Open problems: tests that only GitHub Actions can run (`ci.yml` has never run):
- PostgreSQL: db-roles, identity, catalog, orders `tests/integration/database.test.ts` (catalog and orders SQL ran only on PGlite). Playwright: all `tests/e2e` specs.
- Unticked for that reason: K-3.4.3, K-4.4.2, K-4.4.3, two Part 4 done-when items and earlier Part 1 to 3 ones.
- `npm run test:python` fails here: pydantic is not installed and cannot be installed (read-only file system).

Unfixed review findings. Part 4 (D-62, no Critical or Required), Optional: `orders/src/services/order-service.ts:114-124,161-165` failed status change leaves order pending; `orders/src/repositories/service-call.ts:57` no body cap; `pg-order-repository.ts:109,173` ROLLBACK hides first error; `web/src/server/order-routes.ts:50-66` cart price proxy has no own limit (check); `CartView.tsx:93` checkout shows no total. Limitation (D-60): catalog internal listing has no `archived` field, so archived listings can be ordered.
Part 3 (D-59), Optional: `catalog-service.ts:497-505` edit leaves listing pending on DB failure; `pg-listing-repository.ts:193-195` ROLLBACK hides first error; no body size cap in `catalog/src/repositories/service-call.ts:261` and `web/src/server/clients/service-call.ts:270`; `catalog/src/routes/app.ts:290-293` asks identity before token check. Nit `web/.../service-call.ts:196-197`, `search-params.ts` comma expressions.
Parts 1 and 2 Optional: web size cap, `web.ts:6` throws on invalid WEB_ORIGIN, `account-routes.ts:37` last X-Forwarded-For entry, identity attempt limit after validation, no SIGTERM in identity, whole Cookie header forwarded, global turbopack alias, no test for the identity pool error listener.

Decisions: D-62 review of Part 4, D-63 dataset re-check workflow and hard stop.
Verified here: `npm run check`, `npm run test:unit` (106 tests). Not run: workflow, script against the real sites, python tests (no pydantic).
