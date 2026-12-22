# PROGRESS.md

Last completed Part: Part 9 (proof), batches 9.1 to 9.4.
Branch: `part-9-junior-review`. Pull request: opened by the agent, only the owner merges.
K-9.2.2 is ticked: e2e run 50920758763 on main passed in GitHub Actions (flows 38, proof 17, axe included).
K-9.4.1: junior review, record is D-107 in DECISIONS.md. K-9.4.2: the one Required finding is fixed in `moderation/src/services/moderation-service.ts` (a concurrent decision no longer leaves the owner with the loser's status).
Ran here: `check:docs`, `check:readme`, `check:workflows`, root `test:unit`, web unit tests, moderation unit and API tests and type check. Not run here: `pytest trust/tests` (scikit-learn 1.10.0 is not installable here, the pin is unchanged), Playwright, PostgreSQL tests, the seven services.
Next step: the owner reads D-107, commits nothing under docs/proof/ unless a new run, and does the `User check:` lines.
Open problems: T-WEB-016, T-WEB-028, T-WEB-029 have no proven cause. Form submits that change data are not guarded against a 429. Proof step 10 kills the pid in `TRUST_PID_FILE`, not shown to be trust itself.
Fraud model: train run 50962860129 on main succeeded (2026-12-22T03:24Z), so the fraud step ran. The comparison of that run's fraud.json with `trust/models/fraud.json` is a `User check:` line and is not done.
Not fixed (Optional and Nit of D-107): no direct test for `formatPrice`; two `sign-in-prompt.tsx` files (community, orders); two `checks.py` modules in trust; no response size cap in five `service-call.ts` copies; `use-*` hooks that only return functions; `textCopy` vs `text`; one long line at `moderation-service.ts:90`; mixed file name case in web components; `any` in a JSDoc of `check-readme-proof.mjs:79`.
Older Optional findings still open: D-59 (catalog edit leaves a listing pending after a database failure, failed ROLLBACK hides the first error), D-62 (orders pending after failed status change, cart price proxy limit, no checkout total).
Noticed, not changed: Step 9 of the proof shows "Status: Confirmed"; the README says so.
Skipped: nothing in the fix round. The junior review was a sample, not a line-by-line read, and ran in the author's sandbox.
Unticked on purpose: all `User check:` lines, earlier K-8.5.1, K-8.5.2, K-3.4.3, K-4.4.2, K-4.4.3, K-5.1.1, K-5.1.2, K-6.3.2, K-6.5.2, K-7.4.2, K-7.5.3.
Decisions: D-62 to D-107.
Why: correctness first, then the smaller change.
