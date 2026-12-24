# PROGRESS.md

Last completed Part: Part 9 (proof), batches 9.1 to 9.5. PR #32 (README, Part 9 proof) is merged into main.
Branch: part-9-readme-summary. Pull request: #33 (https://github.com/JEWKoh/marketplace-trust/pull/33), only the owner merges.
Batch 9.5 (K-9.5.1 to K-9.5.7): the README is a summary of 120 lines or fewer in a fixed section order (D-109). Architecture, Run it locally and Tests are in `docs/ARCHITECTURE.md`, `docs/RUN-LOCALLY.md` and `docs/TESTING.md`. Owner setup and the document table are in `docs/BUILD-PROCESS.md`, the 12 screenshots in `docs/PROOF.md`, the full limitations in `docs/LIMITATIONS.md`, licence text under `docs/`. D-108 and D-109 are the records.
`scripts/run-local.sh` (executable) starts PostgreSQL schemas, seven services and the web app, tokens go to `.local/run.env` (git ignored). `check-readme-proof.mjs` also checks the docs pages, the README Honest limits section, the 120 line limit, the section order and every relative link of README.md and docs/.
Ran here: `npm run check`, `npm run check:readme`, `npm run check:docs`, `npm run test:unit` (207), web `npm run test:unit` (380). Not run here: `scripts/run-local.sh` (no PostgreSQL in Kiro), shellcheck (not installed), Playwright, PostgreSQL tests, `pytest trust/tests`.
Next step: the owner opens the pull request, reads the new README, runs `scripts/run-local.sh up` once more if wanted, and does the `User check:` lines.
Next step: the owner reads the new README, runs `scripts/run-local.sh up` once more if wanted, and does the `User check:` lines.
Open problems: T-WEB-016, T-WEB-028, T-WEB-029 have no proven cause. Form submits that change data are not guarded against a 429. Proof step 10 kills the pid in `TRUST_PID_FILE`, not shown to be trust itself.
Fraud model: comparing fraud.json of train run 50962860129 with `trust/models/fraud.json` is a `User check:` line and is not done.
Not fixed (Optional and Nit of D-107): no direct test for `formatPrice`; two `sign-in-prompt.tsx` files; two `checks.py` modules in trust; no response size cap in five `service-call.ts` copies; `use-*` hooks that only return functions; `textCopy` vs `text`; one long line at `moderation-service.ts:90`; mixed file name case in web components; `any` in a JSDoc of `check-readme-proof.mjs`.
Older Optional findings still open: D-59 and D-62.
Noticed, not changed: Step 9 of the proof shows "Status: Confirmed"; docs/PROOF.md says so.
Skipped: running `scripts/run-local.sh` in Kiro. It was tested by the owner outside Kiro.
Unticked on purpose: all `User check:` lines, earlier K-8.5.1, K-8.5.2, K-3.4.3, K-4.4.2, K-4.4.3, K-5.1.1, K-5.1.2, K-6.3.2, K-6.5.2, K-7.4.2, K-7.5.3.
Decisions: D-62 to D-109.
Why: correctness first, then the smaller change.
