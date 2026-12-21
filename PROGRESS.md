# PROGRESS.md

Last completed Part: Part 9 (proof), batches 9.1 to 9.3, plus two fixes after the first e2e runs (D-96, D-97). K-9.2.2 results are still missing.
Branch: `part-9-e2e-fix`. Pull request: number to be filled by the owner (new small PR, because PR #20 was already merged). Only the owner merges.
Fix A: identity answered 429 on sign-in and sign-up (5 per 60 s per IP). The specs now sign in each seeded account once in `tests/e2e/auth.setup.ts` and reuse the session, the helpers in `tests/e2e/auth-helpers.ts` wait for Retry-After and retry once, and Playwright uses one worker. Identity is unchanged (D-97).
Fix B to D: T-WEB-006 selects `p.form-error`. T-A11Y-003 expects the category and title links of the home page. Listing title links are 44 px high (`web/src/app/globals.css`, test `web/tests/unit/target-size.test.ts`).
Fix E: T-WEB-017 waits for the become-seller reload before it opens `/sell` (also in `becomeSeller` of `proof-helpers.ts`).
Debugging: `e2e.yml` uploads `tests/e2e/test-results/` as the `test-results` artifact. Playwright keeps a trace and a screenshot on failure.
Ran here: `npm run check:docs`, `npm run test:unit`, web unit tests, all ok. Not run here: `e2e.yml`, Playwright, PostgreSQL, the services (GitHub Actions only).
Next step: the owner runs `e2e.yml` again and reads the `test-results` artifact. Then the owner commits the artifacts to `docs/proof/`, and a new session runs K-9.4, the junior review.
Open problems: T-WEB-016 (seller heading), T-WEB-028 (search link) and T-WEB-029 (empty inbox) have no proven cause and were not changed; they may follow from A. The "Go to search" link of the old placeholder page no longer exists, so T-A11Y-003 no longer lists it. `train.yml` does not run `training.fraud_pipeline` (owner decision).
Unticked on purpose: K-9.2.2 (e2e only runs in GitHub Actions), all `User check:` lines, earlier K-8.5.1, K-8.5.2, K-3.4.3, K-4.4.2, K-4.4.3, K-5.1.1, K-5.1.2, K-6.3.2, K-6.5.2, K-7.4.2, K-7.5.3.
Unfixed Optional findings, Parts 7 and 8, and earlier Optional findings: unchanged, see the Part 9 review in the pull request of PR #20.
Decisions: D-62 to D-97.
