# PROGRESS.md

Last completed Part: Part 7 (moderation), batches 7.1 to 7.5, except K-7.4.2 and K-7.5.3 (below).
Branch: `part-7-moderation`, local, from `main` after #16 and #17. Pull request: not yet opened, the orchestrator opens it (K-7.5.3 stays unticked until then).
Next step: review of Part 7 with /code-review-and-quality (a pull request review, then fix findings test first), then Part 8 (fraud scoring in trust and orders).
Part 7 batches: 7.1 review of Part 6 (D-82), documents self-review (D-83), 7.2 moderation service (D-84), 7.3 owners use the real queue (D-85), 7.4 web queue and audit pages (D-86), 7.5 coverage and scan (D-87).
Review of Part 6: no Critical finding. Required, fixed with a test first: community `setMessageStatus` left a rejected message unqueued so the resend sent it again. The same flaw in catalog was found by the wiring test and fixed in batch 7.3.
Coverage (ran here, with fakes): moderation domain 100, API 100, service 100 percent lines (targets 90, 80). Web moderation components 90.9 to 100 percent lines (target 70).
Not covered here: PostgreSQL store, `main.ts`, `migrate.ts` of moderation.
`npm audit`: 0 vulnerabilities in root, web, identity, catalog, community, orders, moderation. Licence audit ok. `pip-audit` not installed, not run. No upgrades.
Unticked on purpose: K-7.4.2 (Playwright T-WEB-023, T-WEB-025 ran only in GitHub Actions), K-7.5.3, and all `User check:` lines.
Open problems: tests that only GitHub Actions can run (`ci.yml` has not run on these commits):
- PostgreSQL: `tests/integration/database.test.ts` of db-roles, identity, catalog, orders, community, moderation (T-MOD-012, the append-only audit role). Playwright: all `tests/e2e` specs.
- Also unticked: K-3.4.3, K-4.4.2, K-4.4.3, K-5.1.1, K-5.1.2 (D-62), K-6.3.2, K-6.5.2, and earlier Part 1 to 4 items.
- Not run here: `python -m pytest trust/tests` and `npm run test:python` (pydantic missing).
Unfixed Optional findings: orders `order-service.ts:114-124,161-165` failed status change leaves order pending; no body cap in `service-call.ts` of orders, catalog and web; `ROLLBACK` hides the first error in the pg repositories of orders and catalog; catalog `catalog-service.ts:497-505` edit leaves listing pending on a DB failure; catalog `queue-timer.ts` coverage 83/80 (D-73); `setMessageStatus` and `setReviewStatus` in community are near copies.
Noticed, not changed: two moderators who decide one item at once can make the owner change status twice before the second gets E_CONFLICT (D-84); no header link to `/moderation` (D-86); owners send no `checks`, so real items show "No scores" (D-86).
Decisions: D-62 to D-87.
