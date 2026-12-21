# PROGRESS.md

Last completed Part: Part 5 (trust) is done and reviewed (D-68, D-75). Part 6 batch 6.1 (review of Part 5) is done (D-68, D-73). Batch 6.2 (community messages, K-6.2.1 and K-6.2.2) is built and ticked (D-76), and its review findings are fixed (D-77).
Branch: `part-6-messages`. Pull request: #16 (`part-6-messages` into `main`), open, not merged. Earlier pull requests: #15 `part-5-parity`, #14 `part-5-close`, #13 `part-5-models`.
Review of batch 6.2 on pull request #16, three findings:
- The CI job "build" failed at `scripts/check-pr-body.mjs`: the description had no "Noticed, not changed:" and no "Skipped:" line. A new description has both.
- `hasThread` counted held and blocked messages, so a seller could answer a hidden-only thread (NF-FS-01). Test `6f62722`, fix `6dca11d`: only published messages count (D-77).
- A message could stay pending after a failed update and was never retried. Confirmed by reading the code. Test first, then `resendDue` scores pending messages older than 60 seconds (D-77).
Ran this session: `npm run check` ok, `npm run test:unit` 109 pass (15 files), community `npm run typecheck` ok, community `npx vitest run --project unit --project api --project integration`: 103 pass, 8 skipped, and `tests/integration/database.test.ts` fails to start (no `TEST_ADMIN_DATABASE_URL`, no PostgreSQL server here). `npm audit` in `community`: found 0 vulnerabilities. `check-commit-scope` ok.
Not run this session: `python -m pytest trust/tests`, `npm run test:python` (pydantic is missing and cannot be installed here).
Batch 6.3 (web inbox and message seller form, D-78): K-6.3.1 is ticked. K-6.3.2 is built but unticked, because T-WEB-028 and T-WEB-029 are Playwright tests that ran only in GitHub Actions; the component, route and client tests ran here (web 298 pass).
Batch 6.4 (community reviews, sentiment summaries, disagreement signal and review seed, D-79): K-6.4.1 and K-6.4.2 are ticked. The community unit, api and integration tests that use fakes pass (151); the PostgreSQL tests in `community/tests/integration/database.test.ts` ran only in GitHub Actions.
Batch 6.5 (web reviews, summaries, review form and seller trend, D-80): K-6.5.1 is ticked. K-6.5.2 is built but unticked, because T-WEB-039, T-WEB-042, T-WEB-043 and T-WEB-045 are Playwright tests that ran only in GitHub Actions; the component, route and client tests that mirror them ran here (web 347 pass, `npm run typecheck`, `npm run lint` and `next build` ok).
Next step: Part 6 batch 6.6 (coverage and scan report). Merge of pull request #16 is the owner's.
Open problems: tests that only GitHub Actions can run (`ci.yml` has not run on these commits):
- PostgreSQL: db-roles, identity, catalog, orders, community `tests/integration/database.test.ts` (the new community `listStalePending` SQL and the `hasThread` change ran only on the memory fake here). Playwright: all `tests/e2e` specs.
- Unticked for that reason: K-3.4.3, K-4.4.2, K-4.4.3, two Part 4 done-when items and earlier Part 1 to 3 ones. K-5.1.1 and K-5.1.2 are unticked too (D-62).
- The owner's reports in D-75 (parity, trust coverage 97 percent, audit job) were not seen here.
Unfixed Optional review findings, kept short: orders `order-service.ts:114-124,161-165` failed status change leaves order pending; no body cap in `service-call.ts` of orders, catalog and web; `ROLLBACK` hides the first error in `pg-order-repository.ts` and `pg-listing-repository.ts`; catalog `catalog-service.ts:497-505` edit leaves listing pending on a DB failure; catalog `queue-timer.ts` 83/80 coverage is below 90 and the overlapping resend guard is untested (D-73). Parts 1 and 2 Optional items are in D-62 and earlier decisions.
Decisions: D-62 to D-80; D-80 is web reviews and the seller trend.
