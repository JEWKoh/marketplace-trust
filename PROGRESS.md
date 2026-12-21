# PROGRESS.md

Last completed Part: Part 6 (messages and reviews), batches 6.1 to 6.6.
Branch: `part-6-web-reviews`. Pull request: not yet opened, orchestrator opens it. Earlier: #16 `part-6-messages`, open, not merged (merge is the owner's).
Next step: review of Part 6 with /code-review-and-quality (a pull request review, then fix findings test first), then Part 7 (moderation).
Part 6 batches: 6.1 review of Part 5 (D-68, D-73), 6.2 messages (D-76, D-77), 6.3 web inbox (D-78), 6.4 community reviews (D-79), 6.5 web reviews and trend (D-80), 6.6 coverage and scan (D-81).
Coverage against SPEC 11.1 (ran here, with fakes): community domain 100, API 97, service 94.7 percent (targets 90, 80). Web 93.6 percent over the package, inbox and review files 90.9 to 100 percent lines (target 70).
Not covered here: PostgreSQL repositories of community (10 and 4 percent), `main.ts`, `migrate.ts`.
`npm audit`: 0 vulnerabilities in root, web, community, catalog, orders, identity. trust and contracts have no `package.json`. `pip-audit` not installed, not run. No upgrades.
Unticked on purpose: K-6.3.2 and K-6.5.2 (Playwright T-WEB-028, 029, 039, 042, 043, 045 ran only in GitHub Actions). All `User check:` lines are unticked.
Open problems: tests that only GitHub Actions can run (`ci.yml` has not run on these commits):
- PostgreSQL: `tests/integration/database.test.ts` of db-roles, identity, catalog, orders, community. Playwright: all `tests/e2e` specs.
- Also unticked: K-3.4.3, K-4.4.2, K-4.4.3, K-5.1.1, K-5.1.2 (D-62), and earlier Part 1 to 4 items.
- Not run here: `python -m pytest trust/tests` and `npm run test:python` (pydantic missing). The owner's reports in D-75 were not seen here.
Unfixed Optional review findings: orders `order-service.ts:114-124,161-165` failed status change leaves order pending; no body cap in `service-call.ts` of orders, catalog and web; `ROLLBACK` hides the first error in the pg repositories of orders and catalog; catalog `catalog-service.ts:497-505` edit leaves listing pending on a DB failure; catalog `queue-timer.ts` coverage 83/80 (D-73).
Decisions: D-62 to D-81.
