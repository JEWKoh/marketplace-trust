# PROGRESS.md

Last completed Part: Part 8 (fraud scoring), batches 8.1 to 8.6, except K-8.5.1 and K-8.5.2 (below).
Branch: `part-8-fraud`, from `main`. Pull request: #19 (open).
Next step: review of the Part 8 pull request with /code-review-and-quality, then Part 9 (proof).
Fraud model: a negative result on synthetic data (D-89, label noise). Test cost 6555 at threshold 0.05, hold-nothing 6150, hold-everything 19385 (`docs/proof/metrics.json`).
Coverage (ran here, with fakes): orders wiring 98.8 to 100 percent lines (target 90/80); web orders and moderation components 87.5 to 100 percent (target 70). Trust coverage not measured (pytest-cov not installed); 295 trust and unit tests pass.
Not covered: orders `main.ts`, `migrate.ts`, PostgreSQL repository; web `use-moderation-actions.ts`. New orders SQL (listUnqueued, markQueued, buyerActivity, fraud_score write) was only checked against the memory fake.
`npm audit`: 0 vulnerabilities in root, web, identity, catalog, community, orders, moderation. `pip-audit` not installed, not run. No upgrades.
Unticked on purpose: K-8.5.1, K-8.5.2 (T-WEB-051, T-WEB-052 are Playwright, CI only), all `User check:` lines, and earlier items K-3.4.3, K-4.4.2, K-4.4.3, K-5.1.1, K-5.1.2, K-6.3.2, K-6.5.2, K-7.4.2, K-7.5.3.
Only GitHub Actions can run: every `database.test.ts` (PostgreSQL, incl. T-MOD-012) and all Playwright specs. `train.yml` was not edited, so CI does not yet run `training.fraud_pipeline` (Optional, owner decision, needs its own commit).
Unfixed Optional findings, Part 7 review: audit append-only rests on `REVOKE FROM CURRENT_USER` (`moderation/migrations/001_moderation.sql:44`); no response size cap in `service-call.ts` of moderation, community, orders, catalog and web; `community-service.ts:396-405` review not marked queued after a decision; `ModerationQueue.tsx:92-101` rollback with two decisions in flight.
Earlier unfixed Optional: orders `order-service.ts:114-124,161-165` failed status change leaves order pending; `ROLLBACK` hides the first error in pg repositories of orders and catalog; catalog `catalog-service.ts:497-505`; catalog `queue-timer.ts` coverage 83/80 (D-73); community `setMessageStatus` and `setReviewStatus` near copies.
Nits: `queueItemView` unused in `moderation/src/domain/schemas.ts:54-69`; unused `"patch"` in `moderation/src/routes/app.ts:221`.
Noticed, not changed: two moderators deciding one item at once (D-84); no header link to `/moderation` (D-86); owners send no `checks`, so items show "No scores" (D-86).
Open problems: the fraud model costs more than hold-nothing (D-89); PostgreSQL and Playwright tests ran only in GitHub Actions; K-8.5.1, K-8.5.2 and earlier items are unticked; `train.yml` does not run `training.fraud_pipeline` (owner decision); `pip-audit` and trust coverage not run; unfixed Optional findings and Nits are listed above.
Not run here: Playwright, PostgreSQL integration tests, `pip-audit`, trust coverage.
Decisions: D-62 to D-92.
