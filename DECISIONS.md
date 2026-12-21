# DECISIONS.md: choices, sources and reasons

Status: planning stage. Every decision follows FRAMEWORK.md section 6. Priority order, highest first: security, correctness, smaller change, lower credit cost, simplicity. Where a higher priority lost to a lower one, the record says so. Facts were checked on 2026-12-20 (the date of this document) unless another date is given. Anything that could not be checked is marked "Not verified:" with the reason.

Contents: 1 how facts were checked, 2 package decisions (D-15), 3 licence exceptions, 4 package rules, 5 decision records D-01 to D-53, 6 carry-over rules table (D-29) and 6.1 working-method rules table (D-41 to D-48), 7 Not verified list.

## 1. How facts were checked

The authoring sandbox reached these sources: the npm registry (`npm view`, lockfile-only resolution in a temporary folder outside the repository), PyPI JSON (`https://pypi.org/pypi/<package>/json`), the GitHub REST API (releases, tags, repository file contents), and Docker Hub tag lists. It could not reach huggingface.co, archive.ics.uci.edu, www.postgresql.org, www.better-auth.com, nextjs.org or expressjs.com (HTTP 403 from the sandbox proxy, or no connection). Facts that depend on those sites are therefore either read from a repository mirror (Better Auth documentation source on GitHub, PostgreSQL source mirror on GitHub) or marked Not verified.

| Fact | Starting point | Result on 2026-12-20 | Source | Differs? |
|---|---|---|---|---|
| Node line | Node 24 LTS | Sandbox has v24.24.0. Every pinned package accepts Node 24 (see 2.1 engines column). | `npm view <package> engines` | no |
| PostgreSQL release | Not verified | Source tags `REL_19_0` (commit dated 2026-11-16) and `REL_18_7` (2026-11-09) exist. Docker image tags `19.0`, `18.7`, `18` exist. Chosen: 18.7 (D-02). | https://github.com/postgres/postgres/tags, https://hub.docker.com/_/postgres | new info |
| PostgreSQL licence | permissive | The COPYRIGHT file in the source tree is the PostgreSQL License (permission to use, copy, modify, distribute). | https://github.com/postgres/postgres/blob/master/COPYRIGHT | confirmed |
| Sandbox can run PostgreSQL | Not verified | No `psql` or `postgres` binary is installed. Not tried: installing one. Tests that need PostgreSQL run in GitHub Actions only (D-27). | shell check in the sandbox | answer: no |
| Better Auth licence and owner | MIT | MIT (GitHub API licence field), repository `better-auth/better-auth`, last push 2026-12-20. | https://github.com/better-auth/better-auth | confirmed |
| Better Auth password hashing | Not verified | scrypt, "natively supported by Node.js"; a custom algorithm can be set. | https://github.com/better-auth/better-auth/blob/main/docs/content/docs/authentication/email-password.mdx | answered |
| Better Auth password length | not stated | Defaults: minimum 8, maximum 128. This project sets minimum 12 (D-03). | same file | new info |
| Better Auth cookies | Not verified | All cookies are HttpOnly and Secure only in production mode; `advanced.useSecureCookies: true` forces Secure; default prefix `better-auth`; SameSite=Lax by default; session lasts 7 days by default with `updateAge` 1 day. | https://github.com/better-auth/better-auth/blob/main/docs/content/docs/concepts/cookies.mdx, `concepts/session-management.mdx`, `reference/security.mdx` | answered |
| Better Auth CSRF | not stated | Origin header is validated against `trustedOrigins`; non-simple requests are preferred. | `reference/security.mdx` | new info |
| Better Auth rate limit | not stated | Built in, default 100 requests per 10 seconds, rule for `/sign-in/email` of 3 per 10 seconds, disabled in development by default. This project does not rely on it (D-23). | `concepts/rate-limit.mdx` | new info |
| Better Auth signed tokens | Not verified | A JWT plugin (JWKS) and a Bearer plugin exist. Neither is used (D-13). | `plugins/jwt.mdx`, `plugins/bearer.mdx` | answered |
| Better Auth tables | Not verified | `user`, `session`, `account`, `verification`, camelCase fields; extra fields via `user.additionalFields` (a `role` field with `input: false` is documented); a non-default PostgreSQL schema via `database.schemaName`. | `concepts/database.mdx`, `concepts/users-accounts.mdx`, `adapters/postgresql.mdx` | answered |
| Vercel acquired Better Auth in 2026 | unconfirmed | Not verified: no primary source was found in the repository documentation. Treated as unconfirmed and not relied on. | n/a | still unconfirmed |
| Next.js 16 renamed middleware.ts to proxy.ts | from the owner's notes | Not verified: nextjs.org is unreachable. The installed version's behaviour is checked first in K-1.4. The decision does not depend on it: authorisation lives in server code next to the data (NF-SEC-03). | n/a | Not verified |
| Express 5 | 5.3.0 MIT | 5.3.0, MIT, engines node >= 18, published 2026-10-09; `@types/express` 5.0.6 MIT. | `npm view express@5.3.0` | confirmed |
| Cucumber | 13.3.0 plus 2 moderate advisories | Resolved alone: 87 packages, 2 moderate (semver ReDoS GHSA-rfgr-cjwv-66j6, reached through `@cucumber/cucumber`). The tool's suggested fix is a downgrade to 7.3.2 and is not taken. Not used (D-14). | `npm audit --package-lock-only` in a temporary folder | confirmed |
| Lockfile size and advisories | 280 packages, 343 with Express, 2 moderate | Per service, with Cucumber removed and no `tsx`: web 209 packages, each plain TypeScript service 211, identity (adds Better Auth) 231, e2e 6. `npm audit --package-lock-only`: 0 vulnerabilities in all four. | temporary folders outside the repository | differs: smaller, split per service |
| Install scripts | fsevents only | fsevents (macOS optional) in web, services and identity. None in e2e. `esbuild` appears only if `tsx` is added, so `tsx` is not used (D-28). | lockfile field `hasInstallScript` | confirmed |
| Sharp and LGPL under `images.unoptimized` | Not verified | Still resolved. Next 16.5.1 lists `sharp` ^0.35.6 as an optional dependency, and the lockfile has 27 `sharp` and `libvips` entries, 14 with LGPL-3.0-or-later in their licence expression. Turning optimisation off does not stop npm resolving them. Outcome: named exception X-01 (D-05). | lockfile resolution of next@16.5.1 | answered |
| Python advisories | Not verified | `pip-audit` (resolved with a Python 3.12 dry run) reported "No known vulnerabilities found" for the 22 packages of the trust service and tests, and for the 8 training packages. | `pip-audit` on pinned lists, 2026-12-20 | answered |
| Datasets (Hugging Face and UCI pages) | starting facts from the owner's notes | The four dataset pages were not reachable from the sandbox on 2026-12-20. On 2026-12-21 the owner's assistant checked them by web search (not a download). Licences, row counts and sizes from those results are in DATA.md, each marked "Checked 2026-12-21 by the owner's assistant (web search result of the page, not a download)". Languages, label meaning, file names and checksums stay Not verified. The first task of batch 5.2 (K-5.2.1) re-checks each page from a GitHub Actions runner and stops if a licence differs. | https://huggingface.co/datasets/deepset/prompt-injections, https://huggingface.co/datasets/google/civil_comments, https://archive.ics.uci.edu/dataset/228/sms+spam+collection, https://huggingface.co/datasets/fancyzhx/amazon_polarity | confirmed by search; SMS spam licence conflict in D-48
| Action SHAs | look up | See D-10. All four resolve to commits. | GitHub REST API `releases/latest` and `git/ref/tags/<tag>` | answered |

## 2. Package decisions (D-15)

Rule 2 below prefers a version published at least 7 days before 2026-12-20, so versions published after 2026-12-13 were replaced by the newest older release. Every package is pinned exactly. A package may only be added with a new decision record. No package is added to the repository by this planning work: resolutions were done in temporary folders under /tmp.

### 2.1 JavaScript and TypeScript

| Package | Version | Starting point | Published | Licence | Node engines | Used in | Purpose |
|---|---|---|---|---|---|---|---|
| next | 16.5.1 | 16.5.3 (published 2026-12-19, too new) | 2026-12-07 | MIT | >=20.9.0 | web | Framework for pages (App Router) |
| react, react-dom | 19.3.1 | same | 2026-10-14 | MIT | n/a | web | UI rendering |
| @tanstack/react-query | 5.108.7 | not listed (latest 5.108.9, 2026-12-18) | 2026-12-08 | MIT | none stated | web | Browser-side server state (D-18) |
| zustand | 5.1.0 | not listed | 2026-11-06 | MIT | >=12.20.0 | web | Cart and signed-in role (D-18) |
| zod | 4.6.7 | same | 2026-10-12 | MIT | none stated | all TypeScript packages | Validation and contracts |
| express | 5.3.0 | same | 2026-10-09 | MIT | >=18 | five services | HTTP server for the services |
| pg | 8.23.1 | same | 2026-09-30 | MIT | >=16.0.0 | five services | PostgreSQL client |
| better-auth | 1.7.30 | 1.7.31 (2026-12-18, too new) | 2026-12-07 | MIT | none stated | identity | Accounts, sessions, password hashing |
| typescript | 7.0.2 | 7.1.2 (2026-12-17, too new; 7.1.1 is a release candidate) | 2026-07-08 | Apache-2.0 | >=16.20.0 | all TypeScript packages (dev) | Type-check and build |
| vitest, @vitest/coverage-v8 | 5.1.2 | same | 2026-11-25 | MIT | ^22.12.0, ^24.0.0 or >=26 | all TypeScript packages (dev) | Unit, API, component and integration tests, coverage |
| jsdom | 31.2.0 | not listed (31.3.0 published 2026-12-13) | 2026-12-11 | MIT | ^22.22.2, ^24.15.0 or >=26 | web (dev) | DOM for component tests |
| @testing-library/react | 16.3.3 | not listed | 2026-08-27 | MIT | >=18 | web (dev) | Component tests |
| @testing-library/dom | 10.4.2 | peer of the line above | 2026-09-13 | MIT | n/a | web (dev) | Peer dependency of React Testing Library |
| @vitejs/plugin-react | 6.3.1 | not listed | 2026-12-02 | MIT | ^20.19.0 or >=22.12.0 | web (dev) | React transform for Vitest |
| supertest | 7.3.2 | not listed | 2026-11-07 | MIT | >=14.18.0 | five services (dev) | HTTP API tests |
| @types/node | 24.19.5 | not listed (26.x does not match Node 24) | 2026-12-10 | MIT | n/a | all TypeScript packages (dev) | Node types |
| @types/express | 5.0.6 | same | 2025-12-01 | MIT | n/a | five services (dev) | Types |
| @types/pg | 8.23.1 | not listed | 2026-08-17 | MIT | n/a | five services (dev) | Types |
| @types/supertest | 7.2.1 | not listed | 2026-07-14 | MIT | n/a | five services (dev) | Types |
| @types/react, @types/react-dom | 19.3.3, 19.3.0 | not listed | 2026-11-25, 2026-09-09 | MIT | n/a | web (dev) | Types |
| @playwright/test | 1.66.0 | 1.66.1 (published 2026-12-20, too new) | 2026-12-10 | Apache-2.0 | >=20 | `tests/e2e` (dev, GitHub Actions only) | Browser flows and screenshots |
| @axe-core/playwright | 4.14.1 | same | 2026-11-24 | MPL-2.0 | >=22.12.0 | `tests/e2e` (dev, test-only) | Automated accessibility checks. Exception X-03. |

Not added, and why: `@cucumber/cucumber` (D-14), `next-auth`, `drizzle-orm`, `prisma` (D-03, D-04), `helmet`, `express-rate-limit`, `tsx` (D-28), `@testing-library/user-event` and `@testing-library/jest-dom` (Vitest's own `expect` and the DOM APIs are enough), any state library beyond TanStack Query and Zustand.

### 2.2 Python (trust service and training)

| Package | Version | Starting point | Published | Licence | Used in | Purpose |
|---|---|---|---|---|---|---|
| fastapi | 0.168.0 | 0.168.3 (2026-12-17, too new) | 2026-12-11 | MIT | trust | HTTP API |
| uvicorn | 0.56.0 | 0.58.0 (2026-12-16, too new) | 2026-12-07 | BSD-3-Clause | trust | Server |
| pydantic | 2.14.4 | same | 2026-11-19 | MIT | trust | Request and model validation |
| starlette | 1.10.0 (pinned transitive) | latest 1.11.2 (2026-12-19) | 2026-10-24 | BSD-3-Clause | trust | Pulled by FastAPI, pinned to a version older than 7 days with a constraint (FastAPI needs >=1.6.0) |
| opentelemetry-api | 1.46.1 (pinned transitive) | latest 1.46.2 (2026-12-17) | 2026-12-04 | Apache-2.0 | trust | Pulled by FastAPI (>=1.44.0), pinned the same way |
| pytest | 9.2.0 | same | 2026-10-27 | MIT | trust (dev) | Tests |
| httpx | 0.29.0 | same | 2026-11-26 | BSD-3-Clause | trust (dev) | Test client |
| scikit-learn | 1.10.0 | same (needs Python >= 3.12) | 2026-12-09 | BSD-3-Clause | training only | Training and the parity test. Not installed in the running service. |
| coverage | 7.18.0 | not listed (exception to D-15, see D-74) | not checked | Apache-2.0 | CI test job only (dev) | Branch coverage of `trust/src`. Installed by `ci.yml` with `pip install coverage==7.18.0`, not listed in `trust/requirements.txt`, never imported by `trust/src`. |
| numpy | 2.5.5 | same | 2026-11-15 | BSD-3-Clause AND 0BSD AND MIT AND Zlib AND CC0-1.0 | training only | Arrays. Exception X-06. |
| scipy, joblib, threadpoolctl | 1.18.1, 1.6.0, 3.8.0 | pulled by scikit-learn | 2026-08-21, 2026-08-31, 2026-11-05 | scipy licence text with a BSD classifier (X-07), BSD-3-Clause, BSD-3-Clause | training only | Dependencies of scikit-learn. joblib is installed but never used to load a model (D-06). |
| pyarrow | 26.0.1 | not listed | 2026-11-03 | Apache-2.0 | training only | Reads Parquet files of the datasets |
| narwhals, cloudpickle | 2.31.0, 3.1.3 | pulled in by the resolver | 2026-12-08, 2026-11-18 | MIT, BSD-3-Clause | training only | Transitive. `cloudpickle` is installed but nothing loads pickles. |
| pandas | not used | 3.1.2 | n/a | n/a | n/a | Not needed: pyarrow and numpy read and sample the data. Smaller tree. |

The trust service at run time needs only fastapi, uvicorn, pydantic and their dependencies (no numpy, no scikit-learn). The 22-package resolution for trust plus tests (with the two constraints) has no known vulnerabilities. Python 3.11 in the sandbox cannot install scikit-learn 1.10, so the resolution used `pip install --dry-run --python-version 3.12 --ignore-requires-python`. Not verified: a real install on Python 3.12 (first done in K-3.1).

### 2.3 CI tooling

| Item | Version and pin | Date | Why |
|---|---|---|---|
| actions/checkout | v7.0.1, `3d3c42e5aac5ba805825da76410c181273ba90b1` | 2026-07-20 | Get the code |
| actions/setup-node | v7.2.0, `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` | 2026-12-02 | Node 24 |
| actions/setup-python | v7.1.0, `6d4fd22b20465ccc0f7354476588e8df7c9ca0e0` | 2026-10-22 | Python 3.12 |
| actions/upload-artifact | v7.0.2, `cf430e030ddbb5b0abf93d22962f4752f3646cd9` | 2026-10-07 | Upload metrics.json, models, screenshots |
| actions/download-artifact | v7.0.0, `37930b1c2abaa49bbe596cd826c3c89aef350131` | 2026-12-21 | Download models and metrics in publish-models. The SHA was read from the repository tags by the owner's assistant, not checked here |
| postgres container image | `postgres:18.7` | image rebuilt 2026-12-19 | Service container (D-02). Not pinned by digest: Not verified how the image is rebuilt, so a drift check is part of K-1.2. |

Each SHA was read from the GitHub REST API (`releases/latest`, then `git/ref/tags/<tag>`, object type commit) on 2026-12-20. No other action is used: no cache action, no secret-scan action (it needs a token or licence), no deploy action. Playwright browsers are installed inside the job with the Playwright CLI.

## 3. Licence exceptions

Allowed licence ids (rule 1): MIT, ISC, BSD-2-Clause, BSD-3-Clause, Apache-2.0, 0BSD, BlueOak-1.0.0, CC0-1.0, Unlicense. SPDX expressions are evaluated: OR is accepted if one alternative is allowed, AND only if every part is allowed. WITH, unparsable, SEE LICENSE IN, UNLICENSED and a missing field fail closed. Every other licence is a named exception.

| ID | Package and version range | Licence | Where it appears | Why it is not shipped | Decision and date | Attribution |
|---|---|---|---|---|---|---|
| X-01 | `@img/sharp-libvips-*` (10 packages) and `@img/sharp-*` entries with an `AND LGPL-3.0-or-later` expression (4 packages), under `sharp` 0.35.6, version range as resolved with next 16.5.1 | LGPL-3.0-or-later (alone or in an AND expression with Apache-2.0 and MIT) | web lockfile only, optional dependencies of next | Optional, platform-specific, unmodified, never imported by project code, not bundled into any distribution, and nothing is hosted. Images are served unoptimized, so the code is not run. | D-05, 2026-12-20 | Listed in NOTICE.md |
| X-02 | `lightningcss` and its 11 platform packages 1.33.0 | MPL-2.0 | Dev only, through vitest, in web and in each service lockfile | Test tooling, unmodified, not part of any running service | D-15, 2026-12-20 | none required |
| X-03 | `@axe-core/playwright` 4.14.1 and `axe-core` | MPL-2.0 | `tests/e2e` only | Test-only, unmodified | D-15, 2026-12-20 | none required |
| X-04 | `caniuse-lite` 1.0.30001835 (range as resolved) | CC-BY-4.0 | web lockfile, production tree, through next | Browser data used by the build, unmodified, not redistributed | D-15, 2026-12-20 | Attribution in NOTICE.md |
| X-05 | `certifi` 2026.11.20 | MPL-2.0 | trust test tree, through httpx | Test-only, unmodified | D-15, 2026-12-20 | none required |
| X-06 | `numpy` 2.5.5 | BSD-3-Clause AND 0BSD AND MIT AND Zlib AND CC0-1.0 (Zlib is not on the allowed list) | training tree only | Training only, never installed in the running service. Zlib is a permissive licence. | D-15, 2026-12-20 | none required |
| X-07 | `scipy` 1.18.1 | The metadata field holds licence text, and a BSD classifier. Not verified: the full licence text of bundled parts. | training tree only | Training only | D-15, 2026-12-20 | none required |
| X-08 | `typing_extensions` 4.16.0 | PSF-2.0 | trust run-time tree (through pydantic and FastAPI) | Permissive, unmodified. Nothing is distributed. | D-15, 2026-12-20 | none required |

Not verified: whether Next.js 16.5.1 can be installed with `--omit=optional` without losing its platform compiler package (not tried), which would remove X-01 from an install but also removes other optional packages. The audit script lists the exceptions found in each lockfile and fails on any not listed here.

## 4. Package rules

1. Allowed licences and exceptions as in section 3. The audit is a plain script (`scripts/licence-audit.mjs`) with its own fixture tests (NF-LIC-01).
2. Prefer a version published at least 7 days ago. Pin exact versions (NF-LIC-03).
3. No known high or critical advisory in any tree. Moderate advisories are recorded here with a reason. None were found on 2026-12-20 (NF-LIC-02).
4. Packages with install scripts are listed with a reason. Today: `fsevents` (optional, macOS only, a file-watching binary pulled in by the Vite tooling on macOS, never installed on the Linux runners). Installs in CI use `--ignore-scripts` unless a package here needs its script.
5. PROGRESS.md is 25 lines or fewer and is replaced, not appended (NF-DOC-03).
6. CI: actions pinned to full commit SHAs after each is looked up, `permissions: contents: read` unless a job needs more, no secrets, no deploy (NF-CI-01).

## 5. Decision records

Format: what was decided, the options, why the winner won under the priority order, and whether a higher priority lost.

### D-01 Stack
Decided: TypeScript on Node 24 with Next.js 16.5.1 (web) and Express 5.3.0 (five services); Python 3.12 with FastAPI 0.168.0 for trust.
Options: (a) one language for everything; (b) TypeScript for services and Python for trust; (c) Python for all services.
Why: scikit-learn and pandas-style tooling are Python, and the models must be trained and evaluated there. The web and the services share zod contracts in TypeScript, which gives the contract tests one language. (b) wins on correctness (training and parity test in one ecosystem). It costs two toolchains, which loses on simplicity.
Higher priority lost: no. Simplicity lost to correctness.

### D-02 Database and version
Decided: PostgreSQL 18.7 in a GitHub Actions service container. MySQL was a fair alternative.
Options: PostgreSQL 18.7, PostgreSQL 19.0 (tag dated 2026-11-16), MySQL.
Why: permissive PostgreSQL License (confirmed in the source COPYRIGHT file), JSONB for the queue's check scores, schemas and roles for one-schema-per-service isolation, and a documented service container on Ubuntu runners. MySQL is GPL with a commercial option from Oracle. 18.7 is a seventh patch release of a major line, while 19.0 is five weeks old. Security and correctness favour the older line.
Higher priority lost: no. Not verified: the support dates of both lines (postgresql.org unreachable).

### D-03 Authentication library
Decided: Better Auth 1.7.30 with email and password, a `role` additional field (`input: false`, default buyer), password length 12 to 128, `trustedOrigins` set to the web origin, `useSecureCookies` true.
Options: Better Auth, next-auth (Auth.js), own implementation.
Why: next-auth is not chosen because maintenance moved to the Better Auth team in September 2025 and v5 never left beta (from the owner's notes, Not verified from a primary source). Writing password hashing and sessions ourselves loses on security. Better Auth hashes with scrypt (documented) and sets HttpOnly, Secure, SameSite=Lax cookies.
Higher priority lost: no.

### D-04 Plain pg versus an ORM
Decided: plain `pg` with hand-written SQL migrations and a very small runner (D-22).
Options: plain pg, Drizzle (pre-1.0), Prisma (latest tag was a release candidate).
Why: fewer dependencies, no code generation step, parameterised SQL is the only SQL (NF-SEC-02), and a smaller change. Security and simplicity agree.

### D-05 Pictures, image optimisation and the LGPL outcome
Decided: 12 original SVG pictures served from the repository with `images: { unoptimized: true }`. The `sharp` and `libvips` optional packages (LGPL-3.0-or-later in about 14 entries) still appear in the web lockfile, so they are recorded as named exception X-01: optional, unmodified, never imported by project code, not distributed, and nothing hosted.
Options: (a) accept the exception; (b) install with `--omit=optional`, which was not tried and may remove the compiler binary; (c) leave Next.js.
Why: the exception is the smallest change and the packages do not run when optimisation is off. Security is unaffected. Not verified: option (b).
Higher priority lost: none.

### D-06 Model format
Decided: models are exported as plain JSON (vocabulary, IDF, coefficients, intercept, thresholds) and evaluated by plain Python. Pickle, joblib and any code-running format are never used and a static test enforces it (F-TRU-08).
Options: JSON, ONNX, pickle or joblib.
Why: loading a pickle can run code, which loses on security outright. ONNX adds a runtime dependency. JSON is the smallest change that keeps the service free of numpy and scikit-learn.

### D-07 Fraud data is synthetic
Decided: no real fraud dataset. A seeded generator in the repository creates 20000 orders with documented rules and noise (DATA.md).
Options: Kaggle ULB credit card data (Database Contents License v1.0, needs a login), another real dataset, synthetic data.
Why: the licence and login rule out the Kaggle data, and the features would not match marketplace orders. The README states that fraud metrics measure how well a model recovers the generator's rules and say nothing about real fraud.

### D-08 Text thresholds and bands
Decided: flag at 0.5 or more, block at 0.9 or more; sentiment mixed from 0.4 to 0.6 inclusive; disagreement when stars are 4 or 5 and the probability is 0.2 or less, or stars are 1 or 2 and the probability is 0.8 or more.
Options: tune each threshold on data; use one fixed rule set; use per-check thresholds.
Why: one fixed rule is simpler to explain and test. The first numbers are starting values: batch 5.2 reports precision and recall at these thresholds, and a change needs a new decision record. A wrong sentiment label never hides a review, so the sentiment band has no safety cost.
Higher priority lost: correctness (tuned thresholds) lost to simplicity and credit cost, stated openly.

### D-09 Fail-safe rule
Decided: an item stays `held` and invisible to others whenever trust or moderation is down, slower than 2000 ms or returns an invalid body. Tests exist for catalog (F-CAT-09), community messages (F-COM-03), community reviews (F-COM-09) and orders (F-ORD-06).
Options: fail open (publish when scoring fails); fail closed (hold); reject the request.
Why: fail open loses on security. Rejecting the request loses the seller's input and is worse for correctness. Holding keeps the data and protects other users.

### D-10 CI rules
Decided: actions pinned to full SHAs (section 2.3), `contents: read`, no secrets, no deploy, secret scan by a plain script (`scripts/secret-scan.mjs`), npm audit and pip-audit jobs, a PostgreSQL service container.
Options: tag-pinned actions; a third-party secret scanning action.
Why: tags can move, which loses on security. The usual scanning action needs a token or licence, which breaks "no secrets".

### D-11 Services and ports
Decided: the expected set of seven services and ports, unchanged: web 3000, identity 4001, catalog 4002, community 4003, orders 4004, moderation 4005, trust 4006. No message broker, no API gateway, no service mesh, no Kubernetes.
Options: fewer services; the expected set; more services.
Why: the user asked for this set. A broker, gateway or mesh adds moving parts that no requirement needs, and nothing is hosted. Plain synchronous HTTP is enough for 21 calls. Seven services is more than a project this size needs and was chosen to show the design (README says so).

### D-12 Separate packages, not npm workspaces
Decided: each TypeScript service and web is a separate package with its own `package.json` and lockfile. Shared code is limited to `contracts/` and test helpers.
Options: npm workspaces; separate packages.
Why: per-service audits (the user's requirement) are exact with separate lockfiles, and a dependency in one service cannot leak into another. Workspaces would hoist and mix trees, which loses on security and on clear audits. The cost is duplicated installs in CI, which loses on credit cost.
Higher priority lost: credit cost lost to security. The contracts folder is a deliberate exception to any no-shared-code rule (D-35).

### D-13 Session forwarding
Decided: web forwards the browser's session cookie in `X-User-Cookie`, and each service asks identity to resolve it.
Options: forward the cookie; mint a short-lived signed token with Better Auth's JWT plugin; use the Bearer plugin.
Why: resolving on every request makes sign-out and role changes effective at once and adds no key management. Cost: one extra call per user request (1000 ms timeout). The JWT plugin exists in the documentation (checked) but adds a JWKS endpoint and expiry handling for no required gain.
Higher priority lost: none (security and simplicity agree; speed loses, which is not on the list).

### D-14 Cucumber is not used
Decided: Gherkin feature files are plain text, tagged with the F-ID, and a small script checks that every scenario has exactly one F-ID tag and that tests carry T-IDs.
Options: `@cucumber/cucumber` 13.3.0 (87 packages alone, 2 moderate advisories, the suggested fix is a downgrade to 7.3.2 which is refused); Vitest or Playwright tests that reference the scenario by tag.
Why: the requirement-scenario-test-task chain of FRAMEWORK.md is kept without step definitions, and the dependency surface is smaller. Cost: no automatic binding of steps. Security and simplicity win; correctness of the binding is checked by the script (NF-DOC-02).

### D-15 Packages
Decided: the tables in section 2, each with purpose and licence. Anything else needs a new record before adding. The 7-day rule replaced six starting versions.

### D-16 Datasets
Decided (values checked by web search on 2026-12-21, not downloaded; re-checked from a GitHub Actions runner by K-5.2.1, the first task of batch 5.2):
- Injection: deepset/prompt-injections, apache-2.0 in the page metadata, 546 train and 116 test rows in the card metadata (checked 2026-12-21). Small and narrow in style. Languages and label meaning are Not verified.
- Sentiment: fancyzhx/amazon_polarity, Apache License 2.0 per its card (the uploader's claim, checked 2026-12-21), 1,800,000 training and 200,000 test samples per class. Binary only, no neutral class, reviews from 2013 and earlier. A fixed-seed sample of 100,000 train and 20,000 test rows is used. Risk: Amazon's own terms for the underlying reviews are Not verified. Gate: task K-5.2.1 re-checks the card. If the licence is not Apache-2.0, or the risk is judged too high, the fallback is a small self-written review set that I label myself and describe honestly. SST-2 and IMDB are not used (conflicting or no specific licence).
- Moderation: google/civil_comments, cc0-1.0 per its card, 1,804,874 train, 97,320 validation and 97,320 test rows (checked 2026-12-21). Labels are fractions from 0 to 1. Threshold 0.5 (decision already made): a comment is toxic when its toxicity fraction is 0.5 or more, because a majority of raters marked it. A fixed-seed sample of 100,000 train and 20,000 test rows is used. The class is imbalanced, so F1 and recall are reported, not accuracy.
- Spam: UCI SMS Spam Collection, CC BY 4.0 per UCI, 5,574 English messages (checked 2026-12-21; the Hugging Face copy says licence unknown, see D-48). Attribution is in NOTICE.md and the README. An approximation of marketplace message spam.
- Fraud: synthetic (D-07).
Options for sentiment: use amazon_polarity with a gate; write a small self-labelled set now; skip sentiment.
Why: a large documented set gives a better model than a hand-labelled few hundred rows. Security-neutral. The gate makes a licence problem stop the work instead of passing silently. Higher priority lost: correctness of provenance (Amazon's terms Not verified) lost to credit cost, stated openly.

### D-17 Fraud threshold and class imbalance
Decided: costs of 50 units for a missed fraud and 5 units for a wrongly held order, thresholds from 0.05 to 0.95 in steps of 0.05, flag threshold chosen by lowest validation cost, block at 0.9. Imbalance (3 percent fraud): stratified 60, 20, 20 split, no resampling, threshold chosen by cost rather than by 0.5. A balanced-class-weight variant is trained and reported for comparison only.
Options: threshold 0.5; threshold by F1; threshold by explicit cost; resampling.
Why: the business cost is explicit and changes the best threshold from 0.5 to about 0.09 (5 / 55) for calibrated probabilities, and the table shows it. Resampling changes probabilities and weakens the cost reasoning. The unit costs are assumptions of this demo, not measured.

### D-18 State management on the web side
Decided: server components fetch server data; TanStack Query (5.108.7, MIT) only for browser-side changes and polling; Zustand (5.1.0, MIT) for the cart and the signed-in role; `useState` for local state.
Options: Redux Toolkit; Zustand; React context; a smaller custom store.
Why: the Next.js App Router already owns server data, so most rules about copying server data vanish. Zustand is small and has a persist helper for the cart. A custom store would be about the same size but without a known track record, which loses on correctness. Rules and tests are in NF-ST-01 to NF-ST-05.

### D-19 Review process and label mapping
Decided: review exactly as in SPEC.md section 12. The skill labels map to the FRAMEWORK.md section 4 labels as below. Not verified: the skill's own label names (the skill file is not downloaded or copied, as instructed). The mapping must be checked by the owner after importing the skill. Until then every review prompt tells the reviewer to use the four FRAMEWORK.md labels.

| Skill label (assumed, Not verified) | FRAMEWORK.md label | Merge rule |
|---|---|---|
| Critical, blocker | Critical | Must be fixed. Blocks merge. |
| Required, must fix, important | Required | Must be fixed before merge. |
| Optional, consider, suggestion | Optional | Author decides and records it. |
| Nit, FYI | Nit | Ignore or fix at will. |

Why: the owner imports the skill by hand, so downloading it would break that arrangement. Security: nothing fetched is executed.

### D-20 Part order
Decided: basic orders (without fraud scoring) move from Part 6 to Part 5 of the earlier plan (they are Part 4 and Part 8 after D-42). Fraud scoring, the synthetic generator and the cost threshold stay in the later Part (Part 8 after D-42).
Options: keep orders in Part 6 and reviews in Part 6; move orders to Part 5.
Why: a product review needs a fake order to exist (the user's rule), so reviews cannot be tested end to end before orders. This is a correctness reason. Cost: the earlier Part 5 was larger (seven batches).

### D-21 Python dependencies
Decided: trust at run time needs only fastapi, uvicorn and pydantic. pandas and the Hugging Face `datasets` package are not used. Training uses scikit-learn, numpy and pyarrow.
Why: smaller tree and a service that cannot load code-running formats by accident (no joblib use). Plain evaluation code is about 100 lines.

### D-22 Migration runner
Decided: each of the five database services holds its own copy of a runner of about 40 lines (advisory lock, ordered SQL files, transaction per file, SHA-256 checksum table, refuses a changed applied file, no down migrations). A script compares the copies by hash (NF-DAT-03).
Options: a shared package; a root script; copies.
Why: a shared runner breaks "shared code limited to contracts and test helpers". Copies with a drift check keep services independent. Cost: duplication (credit cost and simplicity lose slightly).

### D-23 Rate limiting
Decided: two layers in memory in each service: 600 requests per 60 seconds per remote address before parsing, and 120 per 60 seconds per client IP (sent by web in X-Client-Ip) on user endpoints, plus the sign-in, sign-up and message limits in SPEC.md section 4. Better Auth's own limiter is not relied on because it is off in development by default.
Why: all internal traffic comes from 127.0.0.1, so a per-address limit alone would throttle web. Counters are lost on restart, which is acceptable for a demo that is not hosted.

### D-24 Sign-up with an existing email
Decided: return E_CONFLICT with a generic message. Enumeration of registered emails is possible and is limited by the sign-up rate limit.
Options: always return success (needs email verification, which needs email); return a conflict.
Why: no email is sent, so the anti-enumeration pattern in Better Auth's documentation (which needs email verification or no auto sign-in) would break sign-up. Security lost to correctness and simplicity here, stated openly.

### D-25 Temporary publish-all scorer
Decided: in Part 3 catalog, and in Part 4 orders, use a `PublishAllScorer` that allows everything, because trust does not exist yet (Part numbers follow D-42). K-5.5.2 deletes it in catalog and K-8.4.2 deletes it in orders. There is no runtime switch.
Why: smallest end-to-end slice first. A runtime flag would be a bypass (NF-ZT-06 forbids bypass flags). Higher priority lost: security (no scoring) lost to the order of delivery for these two parts only.

### D-26 No sort by rating
Decided: search sorts by price ascending, price descending or newest only.
Why: ratings live in community and catalog may not read them. A cross-service sort would need data copying. YAGNI.

### D-27 Sandbox limits
Decided: tests that need PostgreSQL, Python 3.12 packages (scikit-learn 1.10 needs 3.12; the sandbox has Python 3.11.15) or Playwright run only in GitHub Actions. Not verified: whether PostgreSQL can be installed in the sandbox (no binary was found, installing was not tried).
Why: the owner's constraint. Unit tests of pure logic still run in the sandbox.

### D-28 Not adding helmet, express-rate-limit or tsx
Decided: security headers (a few lines), rate limiters (two small classes) and TypeScript execution (compile with `tsc`, run `node dist/...`) are written in the repository.
Why: three fewer packages, and no `esbuild` install script. The code is small and tested (NF-SEC-04, NF-SEC-08).

### D-29 Carry-over rules
Decided: every rule in the owner's earlier patterns block is applied here as a requirement with an ID, or listed as not applicable with a reason (section 6). Design documents live in `.kiro/specs/part-<N>-<service>/design.md`, one per Part (changed by D-42: the earlier layout of one folder per service and one for the repository was replaced by one folder per Part, and the web spec is split by feature into the Part that builds it).

### D-30 Seed approach
Decided: each service that needs seed data has `src/seed.ts` (compiled to `dist/seed.js`). Passwords come only from `SEED_PASSWORD`. Catalog, community and orders find seeded user ids through identity's lookup endpoint by seed email (`@example.test`, a reserved test domain).
Options: fixed ids in a shared file; direct database reads (forbidden); lookup call.
Why: fixed ids would need Better Auth to accept caller-chosen ids (Not verified). The lookup is one narrow endpoint that returns the id only.

### D-31 Cart lives in the browser
Decided: the cart is listing ids and quantities in local storage, validated with zod on load. Prices come from catalog on display and again at checkout.
Options: a cart service or table; browser storage.
Why: smaller change and no new service or table. A tampered cart cannot change a price because orders reads prices itself (NF-SEC and F-ORD-01).

### D-32 Resend timer
Decided: owners resend held, not yet queued items every 60 seconds with a plain timer and a database query that survives restarts.
Why: fail-safe items would otherwise never reach a moderator after an outage. A broker is not allowed (D-11).

### D-33 Blocked items are queued too
Decided: blocked items are sent to the queue so that a moderator can overturn a false positive. They are never shown to other users while blocked.
Why: correctness for sellers and an audit trail. Cost: a few more queue rows.

### D-34 Low-priority review signal keeps the review published
Decided: a review whose stars and text disagree is published and queued at low priority. A moderator reject sets it blocked.
Why: the user's rule says a wrong sentiment label never hides a review by itself.

### D-35 Shared code exception
Decided: `contracts/` (zod schemas, examples, error codes) and test helpers are the only shared code. This is a deliberate exception to any no-shared-code rule.
Why: one definition of each contract avoids drift, and the examples let both sides test the same files, including the Python service.

### D-36 No thread table
Decided: a message thread is the pair (listing id, buyer id) computed from `messages`.
Why: do not store what can be computed. Fewer tables.

### D-37 Secure cookie over plain HTTP on loopback
Decided: set `useSecureCookies` to true even though pages are served over http on 127.0.0.1. Not verified: that the browser used in Actions accepts a Secure cookie on http://127.0.0.1. If it does not, the e2e flow cannot sign in and a new decision record is needed (fallback: serve the web origin over a local HTTPS certificate generated in the job).
Why: security first; documented Better Auth behaviour is Secure only in production mode.

### D-38 Models: artifacts first, committed later
Decided: the training workflow uploads JSON models and metrics.json as artifacts. The train job commits and pushes nothing. The owner commits the files in a later session to `trust/models/` and `docs/proof/`. Changed by D-70: the optional job `publish-models` now pushes copies to a side branch.
Why: the train job needs no write permission (`contents: read`).

### D-39 Moderator accounts exist only through the seed
Decided: no endpoint creates a moderator, and a moderator cannot change role through the API.
Why: privilege escalation through a public endpoint is a security risk. A real project would need an admin flow, which is out of scope.

### D-40 README proof rule
Decided: the README says "Proof: not added yet" and shows no image until files exist in `docs/proof/`, and a script checks every referenced image and number (NF-DOC-01).
Why: honesty rule: no mock-ups and no invented numbers.

### D-41 Autonomous build overrides stop-and-wait
Decided: no approval stops between requirements, design, tasks and build. The seven autonomy rules are in SPEC.md section 14 and override FRAMEWORK.md section 3, which is unchanged on disk, and every older sentence about waiting for approval, asking one question before coding or one batch per session. The only stops are the hard stops of rule 3. A session reviews the previous Part first (rule 4) and builds one Part (rule 7). If the previous Part is not merged after the review, that is the hard stop "an earlier Part it depends on is not merged into main": the session writes it in PROGRESS.md and the owner merges and restarts.
Options: (a) keep the owner approval after each document and each Part; (b) never stop; (c) stop only in the listed cases.
Why: the owner asked for an automatic build, so (a) is out. (b) loses on security (credentials, destructive actions). (c) keeps security and correctness and removes the waiting. Higher priority lost: none. FRAMEWORK.md section 3 lost to the owner's explicit instruction, and SPEC.md wins by FRAMEWORK.md section 6.

### D-42 Parts re-planned per feature service
Decided: nine Parts in dependency order: 1 platform, 2 identity, 3 catalog, 4 orders, 5 trust, 6 community, 7 moderation, 8 fraud, 9 proof. Each is a vertical slice (service, schema, contract and contract tests, web feature folder and pages) with one branch and one pull request. Orders come before trust and keep the temporary `PublishAllScorer` (D-25) until Part 8, because trust has no order endpoint until Part 8 (F-TRU-07). Catalog (Part 5) and community (Part 6) use a moderation client with a fake until Part 7, and items stay held and are resent every 60 seconds (D-09, D-32). Reviews need orders (eligibility), so community follows orders. Part 8 adds fraud to trust and orders and Part 9 adds the proof. The old-to-new batch map is in SPEC.md section 2. The `.kiro/specs/` folders were moved with `git mv` to `part-<N>-<service>/`, the web spec was split by feature, and K-ids were renumbered to K-part.batch.n. F-IDs, NF-IDs and T-IDs did not change.
Options: (a) keep horizontal stages; (b) one Part per service in the default order; (c) merge identity into catalog.
Why: (b) gives a demoable slice per pull request and keeps each pull request reviewable (lower credit cost per session). (c) was rejected because it mixes the security-critical identity service with a larger one. Higher priority lost: security (no scoring of orders in Parts 4 to 7) lost to the dependency order, as in D-25. Nothing is shown to buyers as scored.

### D-43 ID and table format
Decided: IDs follow FRAMEWORK.md section 1.1 (F-AREA-nn, NF-AREA-nn, T-AREA-nnn, K-part.batch.n, D-nn, E_NAME). Each Part's design is the design.md in its Kiro spec folder, with the owner's four sections: 1. Scope (what this Part does and does not do); 2. Technical design (components, data flow, API calls, trust boundaries, error handling); 3. Functional test specs (what the user should experience, table `| ID | Scenario | Given | When | Then | Task |`); 4. Technical test specs (what the code should do, table `| ID | Level | Component | Case | Expected | Task |`). Tests reference an ID from design.md. The endpoint table, error table, headers, caps, tokens, data, pages and training pipeline are sub-sections of section 2. The ID column holds the F-ID, NF-ID or T-ID and the Task column holds the K task. FRAMEWORK.md templates 2.1 to 2.4 still apply to requirements, the feature file, the endpoint and error tables and the tasks file. The requirement that each T-ID covers (exactly one) is kept in a coverage sub-section at the end of section 4, because the owner's technical table has no column for it. Each design.md therefore has an extra sub-table `### Requirement covered by each test` at the end of section 4. It is kept so that the 54 pattern tests keep their requirement mapping (correctness over strict format).
Options: (a) the owner's own column names only; (b) FRAMEWORK.md ids with the owner's tables; (c) both formats side by side.
Why: (b) is one format, keeps every existing id and avoids a second numbering. The owner's text for the four sections is now applied as written. Higher priority lost: none.

### D-44 Web calls the services from the server
Decided: the web server calls the services (server components and route handlers under `/api/`). The working method said the browser-side code calls services directly, with no API routes and no server actions. The two cannot both hold here. UI components still never call `fetch`: they use hooks and one `MarketplaceClient` interface with a `FakeMarketplaceClient`, and both pass the same contract suite (NF-CLI-01).
Options: (a) browser calls the services directly; (b) the web server calls them.
Why: security comes first. Service tokens and the session cookie header must not reach the browser, and (a) would need five tokens in the browser or weaker service checks. Risk: the web server becomes the one place holding five outbound tokens. Mitigation: tokens only in server environment variables, never `NEXT_PUBLIC_`, never logged, and a test that fails when a token name appears in a client bundle (T-WEB-046, T-ZT-008). Higher priority lost: none. The smaller-change rule lost to security.

### D-45 Security table, CORS and D-28
Decided: SPEC.md section 21 holds the per-tool table. It names what this project actually uses: zod strict objects and Pydantic `extra="forbid"`, one body cap of 16384 bytes (NF-SEC-05), parameterised SQL, security headers and rate limiters written in the repository (D-28 stays, no `helmet`, no `express-rate-limit`), `npm audit` and `pip-audit`. New requirements: NF-SEC-13 (service URLs and tokens from configuration), NF-SEC-14 (no dynamic code, shell commands or built paths), NF-SEC-15 (no internals in responses), NF-SEC-16 (scans each Part, never an automatic upgrade), NF-SEC-17 (loopback and no CORS header). The working method said CORS allows only the configured web origin and never `*`. Here the services send no CORS header at all, which is stricter, and web compares `Origin` with `WEB_ORIGIN` (NF-SEC-06). Its 10 KB body cap is replaced by 16384 bytes, which is the number already used in every document.
Options: (a) add `helmet` and `express-rate-limit`; (b) keep D-28 and write the table for what exists; (c) allow CORS for the web origin on services.
Why: (b) adds no package (smaller change, lower credit cost) and (c) is not needed because the browser never calls a service (D-44). Higher priority lost: none.

### D-46 Proof script replaces the short demo
Decided: SPEC.md section 23 has a 12-step proof script that the Playwright run in GitHub Actions follows and screenshots (NF-DOC-05, NF-DOC-04). The README links it and shows no result until files exist in `docs/proof/` (D-40).
Why: correctness and honesty: a script of the real flows is checkable, and a timed demo is not offered because nothing is hosted. Higher priority lost: none.

### D-47 Model table and Kiro Web mode
Decided: the "which model for which step" table in SPEC.md section 19.7 is a guide for manual sessions only. Kiro Web autonomous mode forces the model to Auto. Not verified: whether later changes to Kiro Web allow a model choice again (section 7).
Why: a rule that cannot be enforced must not be written as a requirement. Higher priority lost: none.

### D-48 SMS spam licence conflict
Decided: the UCI SMS Spam Collection page (https://archive.ics.uci.edu/dataset/228/sms+spam+collection) is the source and the basis for attribution. It states CC BY 4.0 "provided the appropriate credit is given" (Checked 2026-12-21 by the owner's assistant (web search result of the page, not a download)). The Hugging Face copy (sms_spam) lists the licence as unknown. The Hugging Face copy is not downloaded and not used.
Options: (a) UCI page as the source; (b) Hugging Face copy; (c) drop the spam model.
Why: FRAMEWORK.md section 6 puts security first. A copy with an unknown licence cannot be relied on, and the original publisher states a clear licence, so (a). The attribution (Almeida, T. and Hidalgo, J. (2011), DOI 10.24432/C5CC84) is in NOTICE.md and the README. K-5.2.1 re-checks the UCI page from a GitHub Actions runner and stops the work if the licence differs. Higher priority lost: none.

### D-49 Platform tooling layout (Part 1, batch 1.1)
Decided: the repository root is one npm package (`package.json`, `package-lock.json`) for the platform work: check scripts, contracts and platform tests. Its packages are all from D-15: `vitest` and `@vitest/coverage-v8` 5.1.2, `typescript` 7.0.2, `zod` 4.6.7, `@types/node` 24.19.5. Check scripts are plain Node `.mjs` files under `scripts/`, each with exported functions and a command line entry. Their fixture tests are `tests/unit/*.test.ts` (Vitest project `unit`). Vitest has two projects, `unit` and `integration` (`tests/integration/`), so that tests that need PostgreSQL run by one command (`npm run test:integration`) that fails when the database is missing and never skips. Test helpers are in `tests/helpers/`. Python contract tests run with `python -m pytest tests/unit` (`pytest.ini`). Relative imports between `.ts` files use the `.js` extension because `tsconfig.json` uses `NodeNext`. Test titles start with a T-ID, an NF-ID or F-ID, or `D-14` for the tag check of the feature files itself.
Options: put the tests next to the scripts; a `platform/` package folder; one root package.
Why: a root package is the smallest layout and keeps `contracts/`, `scripts/` and `db/` at the paths SPEC.md section 15 gives. Security and simplicity agree. Cost: the root lockfile is audited like any other package.
Higher priority lost: none.

### D-50 Contracts defined in Part 1 and their layout
Decided: `contracts/<service>/<endpoint>.schema.ts` exports `requestSchema` and/or `responseSchema`. The example files `examples/<endpoint>.valid.json` and `.invalid.json` hold `{ "request": [...], "response": [...] }`, and every exported schema must have at least one valid and one invalid example. Part 1 defines the contracts that SPEC.md already fixes: `contracts/errors.ts` (codes and statuses, checked against SPEC.md section 5.3 by `scripts/check-docs.mjs`), `contracts/service-wide/health` and `error-body`, and `contracts/trust/` for `POST /v1/text/score`, `POST /v1/orders/score` and `GET /v1/models`. The folder is `service-wide` because `common` is a banned name (NF-ARC-02). Each other service adds its contracts in its own Part, provider first (SPEC.md section 19.4). The pydantic mirror of the trust contracts is `contracts/trust/trust_models.py` (strict, `extra="forbid"`) and trust imports it in Part 5. The Python test packages are pinned in `contracts/requirements.txt` (pydantic 2.14.4 and pytest 9.2.0 from D-15, with their dependencies, each published at least 7 days before 2026-12-20). Bounds that SPEC.md does not state were chosen here and are Not verified against the later Part 5 and Part 8 designs: `order_total_cents` 0 to 100000000 (10 lines times quantity 10 times the 1000000 price cap), `account_age_days` 0 to 36500, `orders_last_24h` 0 to 1000, `country_changed` 0 or 1, check name 1 to 40 characters. Parts 5 and 8 change them in `contracts/` first if their designs differ.
Options: define only errors now; define every endpoint now; define what SPEC.md fixes.
Why: NF-CON-01 needs examples that both zod and pydantic parse, and only the trust endpoints are fully described before their Parts. Defining the other services now would invent shapes.
Higher priority lost: none.

### D-51 Extra check files and heuristics (Part 1, batch 1.1)
Decided: `scripts/check-workflows.mjs` (workflow rules, first rule NF-AUT-03) and `scripts/install-scripts.json` (install scripts with a reason, NF-LIC-03) were added to the script list of the Part 1 design, because a rule about workflow files needs a script that reads them. `scripts/check-docs.mjs` also holds the feature file tag check (D-14) and the error code comparison (NF-DOC-02). Two heuristics are written as code and are deliberately simple: the conformance claim check reads sentences that name WCAG and say complies, conforms or meets without a negation, and skips `tests/` and sentences that mention a fixture; the autonomy check reads prose sentences (not table rows) that wait for approval. `scripts/check-workflows.mjs` forbids the words `git push`, `git merge`, `gh pr merge`, force options and merge API calls in every workflow and script, not only pushes to main, because no workflow or script needs any of them. The ticked batches in SPEC.md decide which test folders must exist (NF-TST-01).
Options: a stricter parser for sentences; looser rules; fewer files.
Why: a false negative on a rule about honesty or merging is worse than a false positive that a reviewer can read and fix. Security first.
Higher priority lost: none.

### D-52 Packages used by the platform tests and CI (Part 1, batch 1.2)
Decided: `pg` 8.23.1 and `@types/pg` 8.23.1 (both in D-15) are also dev dependencies of the root package, used only by `tests/integration/db-roles.test.ts` to check the five roles. `pip-audit` 2.10.1 (Apache-2.0, published 2026-06-10, named in SPEC.md section 21 but missing from D-15) is installed by the CI audit job only, with the pin in the workflow, and is not a project dependency. It was run in the sandbox against `contracts/requirements.txt` with `--no-deps --disable-pip` and reported no known vulnerabilities (2026-12-20). Its own dependencies are not pinned because they are never part of the project. The audit command for Python files is `pip-audit -r <requirements file> --no-deps --disable-pip`. The root npm audit and the licence audit also run in that job. The PostgreSQL service container password is derived from the run id (`ci-only-${{ github.run_id }}`): the container is reachable only from the runner and holds no data. The test roles get passwords that the test generates at run time. The role test creates its probe table as the role itself (a table made by the superuser would be refused for lack of table rights and would prove nothing about the schema), and the first version of that test in K-1.2.1 was corrected for this in K-1.2.2. `db/setup.sql` was parsed (not executed) with `pglast` in the sandbox: 26 statements, grammar accepted. Whether psql runs it, and whether the database refuses the roles, is proven only by the CI test job.
Options: install `psql` and `pg` in the sandbox (no PostgreSQL binary exists there, D-27); skip database tests when no database is present (refused: a skipped test proves nothing, SPEC.md section 14 Honesty); use only static checks of `db/setup.sql`.
Why: a real server is the only way to prove that the database refuses a role (T-DAT-001). The tests fail without a server, so the check cannot be skipped by accident. `db/setup.sql` also has a static test that runs everywhere.
Higher priority lost: none. Not verified: that the runner image has `psql` (GitHub-hosted Ubuntu images list a PostgreSQL client, not checked here).

### D-53 Web shell decisions (Part 1, batch 1.3)
Decided: (1) Web CI steps: `ci.yml` now installs, type-checks, lints, builds, tests and audits `web/`, and the licence audit runs on `.` and `web`. `tests/unit/ci-workflow.test.ts` (T-SEC-031) requires an audit step for every package folder that exists, so the added step is required by the existing test and weakens nothing. (2) Lint: no linter is in D-15, so `npm run lint` in web is `web/scripts/check-web-source.mjs`, with fixture tests, for NF-A11Y-06 (click handler on a non-interactive element), NF-A11Y-07 (test ids and selectors in component tests), NF-ZT-09 (no fetch in components and pages) and NF-ZT-10 (feature imports through index.ts). It reads source with `stripSource` from `scripts/check-boundaries.mjs`. (3) Folder layout: where SPEC.md section 15 and `part-1-platform/design.md` section 2.5.2 differ, Part 1 follows design.md for `src/server/clients/`, `src/hooks/`, `src/store/` and the feature names (account, browse, sell), and SPEC.md for `src/shared/ui` and `src/shared/lib`. Only three feature folders exist because a folder is created when a task needs it. (4) Part 1 has no route handler. The Origin check and the JSON headers are `createStateChangingHandler` and `jsonResponse` in `src/server/http.ts`, tested with Request objects. Later Parts wrap each state-changing handler in it. (5) `/p/[id]` exists only to carry the UUID check (T-ZT-016). A valid id shows the unavailable state because the catalog is not connected until Part 3. (6) With `loading.tsx` in place (UIUX.md section 5), Next streams the page, so a `notFound()` answer keeps status 200 and shows the not-found page. The first version of the integration test asserted status 404; it now asserts the not-found text, and the unit test still asserts that `notFound()` is thrown. The requirement says the page is shown, not a status. (7) Next 16.5.1 rewrote `web/tsconfig.json` on the first build (reformatted arrays, added `.next/dev/types/**/*.ts` to include). That output is committed as written. `strict` is true. (8) `@playwright/test` 1.66.0 (D-15) is a root dev dependency for `tests/e2e`. No browser is installed by it, and the sandbox cannot download one, so the five e2e tests have not run. (9) `turbopack.root` is the repository root so that web can import the zod schemas of `contracts/`.
Options: add ESLint with jsx-a11y (not in D-15, needs a new record and a larger tree); keep the 404 status by dropping `loading.tsx` (loses the loading state UIUX.md asks for); put the Origin check in `proxy.ts` (refused: proxy makes no decision, NF-SEC-03).
Why: smallest change that meets each requirement with a running test. Higher priority lost: none. Not verified: that `next build` and the tests behave the same on the GitHub runner, and the e2e tests (T-WEB-002, T-WEB-003, T-A11Y-003, T-A11Y-004, T-A11Y-007) in a real browser.

### D-54 Identity service decisions (Part 2, batch 2.2)
Decided: (1) identity keeps its own zod schemas in `identity/src/domain/schemas.ts` and the contract tests run the same example files through them and through `contracts/identity/` (NF-CON-01), because `contracts/` is outside the package's `rootDir`. Contract files and shapes are in `contracts/identity/`. (2) Identity has no outgoing calls, so T-SEC-002 is tested on the Better Auth answer (a malformed answer is an internal error, never shown), T-SEC-006 is an API test (Playwright cannot run in the sandbox) and T-ZT-008 reads the `caller` field of the log line. (3) The lookup endpoint answers only for `@example.test` addresses, so it cannot be used to find out whether a real address has an account. (4) Better Auth's own rate limiter and logger are off (D-23, NF-OBS-03). (5) The migration SQL was written from the table definitions of the installed Better Auth (`getAuthTables`), not from its CLI, which is a different release line (1.4.21). Not verified: that PostgreSQL accepts it and that Better Auth runs on it; the CI integration job is the first run. (6) `.github/workflows/ci.yml` got identity steps in its own commit, because `scripts/check-workflows.mjs` requires an audit step for every package folder. No step was removed or loosened.
Options: change the checks; leave identity out of CI.
Why: smallest change that keeps every check true. Higher priority lost: none.

### D-55 Client address sent by web to identity (Part 2, batch 2.3)
Decided: web sets `X-Client-Ip` from the last entry of `X-Forwarded-For`, and only if that entry is a valid IP address. Otherwise it sends no header and identity uses the address of the connection (web itself), so the limit then applies to all such visitors together. The last entry is the one added by the nearest proxy, so a browser cannot choose it by sending its own header; the first entry can be forged.
Options: first entry (forgeable, refused); the socket address (not available in Next.js route handlers); no client address (one bucket for all visitors).
Why: smallest change that keeps the rate limit per client without trusting browser input. Higher priority lost: none. Not verified: the header order behind the real hosting proxy.

### D-56 Catalog service decisions (Part 3, batch 3.2)
Decided: (1) Self-review of the three Part 3 documents against SPEC.md, FRAMEWORK.md and the contracts found no conflict with SPEC.md. Gaps were filled here and in `design.md`: the endpoint table now lists E_UNAUTHENTICATED, E_UPSTREAM and E_VALIDATION where the service can send them, and `tasks.md` no longer says it holds checkboxes (they are only in SPEC.md). (2) Sort values are `newest`, `price_asc`, `price_desc`, a missing sort means newest, and `page` starts at 1. Price filters are digits only and within 100 to 1000000. Search text up to 80 characters is matched with `strpos(lower(...))`, so `%`, `_` and `\` are plain characters. (3) A listing that is archived is shown to its owner only, like a held one (SPEC.md and the requirements do not say). Anyone else gets E_NOT_FOUND. (4) The 12 picture keys are `mug`, `teapot`, `lamp`, `backpack`, `chair`, `bottle`, `notebook`, `pen`, `clock`, `scarf`, `hat`, `gloves`, and the 4 categories are `home`, `outdoors`, `stationery`, `accessories`. They are in `contracts/catalog/listing-fields.ts` and `catalog/src/domain/pictures.ts`, a test compares the two. (5) Text is never trimmed or changed, so what is saved equals what was sent (NF-SEC-11). (6) The 60-second timer that sends held or blocked listings to moderation and asks trust again is not built in Part 3. With the PublishAllScorer nothing is held except when the scorer fails, and moderation does not exist. The `queued` column is created and stays false. K-5.5.2 adds the timer with the trust and moderation clients. (7) Catalog reads only `TOKEN_CATALOG_TO_IDENTITY` of its three outgoing tokens, because it calls neither trust nor moderation yet (SPEC.md section 6.1 rule 2: a service holds only the tokens it needs). The test T-ZT-004 requires every `TOKEN_*` name in the source to be in SPEC.md section 15 for catalog. (8) Like identity (D-54), catalog keeps its own zod schemas in `src/domain/schemas.ts` because `contracts/` is outside its `rootDir`, and the same example files run through both (NF-CON-01). Responses of identity are validated with them. (9) A seller edit or an archive on someone else's listing is E_FORBIDDEN when the listing is published and not archived, otherwise E_NOT_FOUND (SPEC.md section 5.4 step 9 and 10). (10) T-SEC-006 is an API test (Playwright cannot run in the sandbox). T-FS-003 and T-FS-004 use fake timers on the one `callService` function that sets the timeouts (2000 ms, identity 1000 ms). (11) `ci.yml` got catalog steps (install, type-check, build, unit and API tests, integration tests, audit, licence audit), added only, because `scripts/check-workflows.mjs` requires an audit step for every package folder.
Options: build the timer now (needs a moderation client that has no endpoint to call); show archived listings to everyone (an archived listing is the seller's removal); share one zod file through contracts (outside `rootDir`).
Why: smallest change that keeps every check true and every requirement testable. Higher priority lost: none. Not verified: the SQL on a real PostgreSQL server. The migration and the repository passed the same store suite on PGlite (PostgreSQL 17 compiled to WebAssembly, run from a folder outside the repository), but `catalog/tests/integration/database.test.ts` runs for the first time in GitHub Actions.

### D-57 Web catalog pages decisions (Part 3, batch 3.3)
Decided: (1) The catalog calls are a `CatalogClient` interface that `MarketplaceClient` extends. The fake and the real client both pass the shared contract suite. The session cookie is an argument of the calls that need it and is used on the server only. (2) Pages are thin. Each calls a view (`HomeView`, `CategoryView`, `SearchView`, `SellerProfileView`, `ProductView`, `SellView`, `EditListingView`, `DashboardListingsView`) with the client, so tests pass the fake and no test mocks the network for page data (NF-ST-05). Browser changes go through `/api/listings`, `/api/listings/{id}` (PATCH) and `/api/listings/{id}/archive`, which check the Origin, the body and the id before catalog is called. Web does not send Origin to catalog because catalog does not check it. (3) The search form takes prices in dollars. Web turns them into cents (100 to 1000000). A value that is not valid is dropped and the page says "Some filters were not valid and were ignored." (4) Catalog has no seller lookup, so the seller profile takes the seller name from the first published listing, and a seller with none gives the not-found page. (5) The edit page `/sell/{id}` finds the listing among the seller's own listings, so a listing of someone else is the not-found page. Archive and Edit are not offered on an archived listing. (6) The picture picker handles arrow keys and Enter itself, because the browser does not do it for every case and jsdom does not at all. (7) Cards and the product page say "No reviews yet" until Part 6. The Add to cart button puts one line in the persisted cart store. (8) Turbopack does not map the `./listing-fields.js` import inside `contracts/catalog/` (written for catalog's NodeNext build) to the `.ts` file, so `next.config.mjs` has one `turbopack.resolveAlias` entry for it. This is application config, not lint, tsconfig, test or CI config. (9) The 12 SVG files in `web/public/pictures/` were drawn in code and checked for size, XML validity and forbidden content, but not looked at in a browser. (10) Existing tests changed only to pass the new props or to give the page a request context: `ProductCard.test.tsx`, `SellForm.test.tsx`, `pages.test.tsx` (the home page is now a view called with the fake) and `p/[id]/page.test.tsx` (mocks `getRequestCookie`). No assertion was removed or weakened.
Options: a client module per feature instead of one interface (more files, no shared fake); fetch in client components with TanStack Query (breaks NF-ST-05); change `.js` imports in contracts (breaks catalog's NodeNext type check).
Why: smallest change that keeps every check true and every requirement testable. Higher priority lost: none. Not verified: the pages in a real browser, and the Playwright specs in `tests/e2e/catalog-pages.spec.ts` (T-WEB-007, 008, 010, 012, 013, 014, 016, 017, 018, 020), which run in GitHub Actions only.

### D-58 Review of Part 3: edit rules and honest ticks (Part 3, after batch 3.4)
Decided: (1) `CatalogService.update` accepts only a published, unarchived listing and answers E_CONFLICT otherwise. `revise` has a `from` status argument and its SQL has `AND status = $7`, so an edit cannot race with a moderator `setStatus` and a blocked or held listing leaves only through moderation (SPEC.md section 5.5). Test T-CAT-031 covers it. (2) T-CAT-014, T-ZT-010 and the T-SEC-005 role matrix assumed that an edit could leave held or blocked; they now state the corrected rule (a held listing stays held after an edit; the matrix edits a separate published listing). No assertion about a published listing was removed. (3) K-3.4.3 and the three Part 3 done-when items about browse, seller and seed are unticked, as in Parts 1 and 2, until the pull request exists and CI has run the PostgreSQL and Playwright tests. (4) Not fixed: the whole Cookie header sent to catalog is the existing Part 1 and 2 finding, now listed once more in PROGRESS.md; the global turbopack alias is small and recorded in D-57; the identity pool error listener has no test because a unit test would only assert a mock.
Options: allow edit of a held listing (lets the seller leave the moderation queue); reject only blocked (leaves the same hole for held).
Why: smallest change that keeps every check true and every requirement testable. Higher priority lost: a seller cannot fix a listing held because trust was down until the resend or moderation decides (Part 5 and 7). Not verified: the new SQL guard on a real PostgreSQL server (the store suite runs it in CI).

### D-59 Senior review of the Part 3 pull request #4 (Part 4, batch 4.1)
Decided: the review ran with the code-review-and-quality skill on `a185491^1..a185491` (identity, catalog, web, contracts) against SPEC.md sections 5.4, 6.1 and 21. Result: no Critical and no Required finding, so K-4.1.2 changed no code. One mutation check (changing the T-CAT-031 guard in `catalog/src/services/catalog-service.ts:501`) was caught by `catalog/tests/api/catalog.test.ts`. Unfixed, for PROGRESS.md: Optional `catalog/src/services/catalog-service.ts:497-505` an edit sets the listing to pending first, so a database failure before `scoreAndSet` leaves it pending and no one can move it (a seller can only archive it); Optional `catalog/src/repositories/pg-listing-repository.ts:193-195` a failed ROLLBACK hides the first error and the connection is released into the pool; Optional `catalog/src/repositories/service-call.ts:261` the response body has no size cap (same as `web/src/server/clients/service-call.ts:270`); Optional `catalog/src/routes/app.ts:290-293` identity is asked about the session before the token permission check, as SPEC.md 5.4 orders it, so a service with the wrong token can cause identity calls; Optional `catalog/src/services/catalog-service.ts:529` the internal listing has no `archived` field (matches the contract), so orders must decide how to treat an archived listing; Nit `web/src/server/clients/service-call.ts:196-197` the doc comment of `ResponseSchema` sits above `maxCookieLength` (stacked comments); Nit `web/src/shared/lib/search-params.ts:38,43,51,56` comma expressions `(a = b), (c = d)` instead of two statements.
Options: raise Optional findings to Required (rejected: none breaks a requirement or a check in section 5.4 or 21).
Why: the review rules fix only Critical and Required in one round (SPEC.md section 12). Not verified: the review ran in the same sandbox as the build, not in a new session on a different model; PostgreSQL-only tests were not run (GitHub Actions only).

### D-60 Self-review of the Part 4 plan (Part 4, batch 4.2)
Decided: (1) The three Part 4 documents were checked against SPEC.md (sections 2, 3, 4, 5, 6, 7.5, 15 and 17), FRAMEWORK.md section 6 and `contracts/`. No conflict with SPEC.md was found, so SPEC.md was not overruled anywhere. (2) Gaps fixed in `design.md`: the POST /v1/orders row no longer lists F-ORD-06 (Part 8, K-8.4.1 and K-8.4.2); the endpoint table lists E_UNAUTHENTICATED, E_VALIDATION and E_UPSTREAM where the service can send them, and a line states the common errors and the check order; the 60-second timer and the fraud features are marked as Part 8 work, as D-56 did for catalog; orders reads only `TOKEN_ORDERS_TO_IDENTITY` and `TOKEN_ORDERS_TO_CATALOG` in Part 4 (SPEC.md section 6.1 rule 2); the actor is the session user and no body carries a buyer id; the seed reads buyer ids from identity and seeded listings by their fixed ids from catalog; `contracts/orders/` is created in K-4.2.1 (SPEC.md section 5.1, NF-CON-01), which SPEC.md covers by NF-CON-01 and which was missing from the plan. In `tasks.md` the sentence about checkboxes now says they are only in SPEC.md, as in Part 3. (3) Limitation, not fixed: the internal listing contract has no `archived` field (D-59), so an archived listing still reads as published and orders cannot refuse it. Adding the field changes the Part 3 contract and catalog, which is outside this Part. SPEC.md says only that a listing that is not published is E_VALIDATION, and the web hides archived listings, so the risk is a stale cart line or a direct API call. It is listed for PROGRESS.md.
Options: add `archived` to `contracts/catalog/internal-listing.schema.ts` now (bigger change across two services); leave the plan unchanged (leaves the F-ORD-06 id and the timer claim wrong).
Why: smallest change that keeps every check true and every requirement testable. Higher priority lost: none. Not verified: the orders migration and queries on a real PostgreSQL server (nothing is built yet).

### D-61 Orders service choices (Part 4, batch 4.2)
Decided: (1) A seller sees an order line only when the order is published (confirmed). Pending, held and blocked orders are not shown to sellers, so the seller view does not reveal an order that fraud scoring may still stop (NF-FS-01); the buyer sees every status of own orders in words and never the hold reason. (2) The buyer view carries the shipping address, the seller view carries none in any status. (3) The same listing twice in one order is E_VALIDATION, and an unknown listing is E_VALIDATION like an unpublished one. (4) Orders keeps the `Scorer` port with `PublishAllScorer`, and a scorer answer that fails its schema or throws leaves the order held with reason `trust_unavailable`, as D-56 did for catalog (T-ZT-010); Part 4 never sets `queued`. (5) Order numbers come from a database identity that starts at 1001. (6) `orders/tests/integration/database.test.ts` and the repository run on PostgreSQL in GitHub Actions only.
Options: show held orders to sellers with the status held (leaks the fraud outcome in Part 8); one `ci.yml` change inside the test commit (the owner asked for a separate repo commit).
Why: smallest change that keeps every check true and every requirement testable. Higher priority lost: none. Not verified: the SQL on a real PostgreSQL server. The migration and the repository passed the same store suite and the seed on PGlite (run from a folder outside the repository), but `orders/tests/integration/database.test.ts` runs for the first time in GitHub Actions.

### D-62 Senior review of the Part 4 pull request #5 (Part 5, batch 5.1)
Decided: the review ran with the code-review-and-quality skill on `57bacce^1..57bacce` (orders, web, contracts, CI) against SPEC.md sections 5.4, 6.1 and 21. Result: APPROVED, no Critical and no Required finding, so K-5.1.2 changed no code. Unfixed Optional findings, for PROGRESS.md: `orders/src/services/order-service.ts:114-124,161-165` a failed status change leaves the order pending; `orders/src/repositories/service-call.ts:57` no response body size cap; `orders/src/repositories/pg-order-repository.ts:109,173` a failed ROLLBACK hides the first error; `web/src/server/order-routes.ts:50-66` the cart price proxy has no own limit (to check); `web/src/features/cart/components/CartView.tsx:93` checkout shows no total. The review file is in `.agents/tasks/task-part-5-trust-gate/`.
Options: raise the stranded pending order to Required (rejected: the state is never visible to others and breaks no check in SPEC.md section 5.4 or 21).
Why: the review rules fix only Critical and Required in one round (SPEC.md section 12). Not verified: the orders and web tests were read, not run, by the reviewer; the review ran in the same sandbox, not in a new session on a different model.

### D-63 Dataset re-check as a manual workflow, Part 5 stops (Part 5, batch 5.2)
Decided: (1) START step 4 needs the licence, row counts and source URL of the 4 datasets in DATA.md re-checked from a GitHub Actions run. The sandbox gets HTTP 403 from huggingface.co and archive.ics.uci.edu and cannot run Actions, so the result does not exist. SPEC.md section 14 rule 3 applies: hard stop. No training code, no trust service and no batches 5.2 to 5.7 were built. (2) Added `scripts/check-datasets.mjs` and `.github/workflows/datasets-check.yml` (workflow_dispatch only, `contents: read`, pinned actions, no secrets, no push). The script compares fetched values with the claims of DATA.md section 1, prints a table and exits 1 on any difference or fetch failure. The comparison logic has an offline unit test (`tests/unit/check-datasets.test.ts`, T-TRU-091 to T-TRU-095, `tests/features/datasets-check.feature`). (3) K-5.2.1 stays unticked: its real scope (feature file and failing tests for the training pipeline and metrics.json) is not met. The next session starts the workflow by hand and reads its result before any other Part 5 work. If a licence differs, DATA.md and D-16 are decided again before training.
Options: wait for the owner to paste the results (not reproducible, not checkable); build the training pipeline on the unchecked claims (breaks the gate in DATA.md and START step 4).
Why: security and correctness before speed. Higher priority lost: none, speed lost. Not verified: the workflow and script have never run. The UCI endpoint `https://archive.ics.uci.edu/api/dataset?id=228` and its field names (`num_instances`, `license`), the Hugging Face `cardData.license` field and the datasets-server `size` response shape are assumed from memory, not seen. The expected rows of amazon_polarity (3,600,000 train, 400,000 test) are the per-class claim of DATA.md times two classes. A first run may fail only because of such an assumption; fix the parsing then, not the claim.

### D-64 Training pipeline: checksums and package versions (Part 5, batch 5.2)
Decided: (1) Dataset files are checked against `- checksum <file>: sha256 <hex>` lines in DATA.md section 8. None is recorded, so a normal `train.yml` run stops before any download with the names of the missing files. It never skips the check. `train.yml` has a `record_checksums` input that downloads the files, prints the lines and trains nothing, so the owner can check the files and record the hashes in a separate commit. (2) Each text model is TF-IDF (scikit-learn defaults, 20,000 terms at most) and logistic regression with seed 42, exported as JSON with no pickle or joblib file. (3) The pipeline tests ran locally on Python 3.11.15 with numpy 2.4.6, scikit-learn 1.9.1 and scipy 1.17.1, because the pinned 2.5.5, 1.10.0 and 1.18.1 need Python 3.12 and are not on the sandbox index. The pins in `trust/requirements.txt` stay as D-15. (4) `actions/upload-artifact` v7.0.2 is pinned to `cf430e030ddbb5b0abf93d22962f4752f3646cd9`, read from the GitHub API.
Why: correctness before speed. Not verified: the source URLs and column names in `trust/training/datasets.py`, the real download, the checksum step, `train.yml` itself, and the pipeline on Python 3.12 with scikit-learn 1.10.0. The parity test (plain code against scikit-learn) belongs to batch 5.3 and is not in `train.yml` yet.

### D-65 Trust text scoring service choices (Part 5, batch 5.3)
Decided: (1) Layout `trust/src/{config,domain,services,routes}` with `src.main`; run with `PYTHONPATH=../contracts/trust python -m src.main` so the pydantic contract models are shared. (2) The service reads only `TOKEN_CATALOG_TO_TRUST`, `TOKEN_COMMUNITY_TO_TRUST`, `TOKEN_ORDERS_TO_TRUST` and `MODEL_DIR`; it refuses to start when a token is missing, shorter than 32 characters or equal to another, when `HOST` is not 127.0.0.1, or when any of the four text model files is missing, over 5 MB, not `.json` or invalid. A model file must have the default token pattern and thresholds equal to SPEC.md section 4; the pattern is never taken from the file as code. (3) The plain evaluator supports word pairs and sublinear term frequency although the current training code uses the scikit-learn defaults (one-word terms, plain term frequency); SPEC.md section 4 says word pairs and sublinear. Not changed here, to be decided in a training change. (4) The injection check applies to listings and messages and not to reviews (SPEC.md section 8). Sentiment adds no check and never changes the decision. Disagreement alone keeps allow, reason `rating_text_mismatch` (contract example) and priority low; a flag or block gives priority normal. (5) No client IP limit: trust is never called by web, so only the address limit exists, and `X-Client-Ip` is ignored (T-SEC-008). Health returns 503 E_UPSTREAM when its readiness function says no, since trust has no database. (6) Not applicable and untested here: T-SEC-006, T-ZT-006, T-ZT-008. `opentelemetry-api` is pinned in `trust/requirements.txt` as D-15 says but not imported. (7) `check-boundaries` needs `trust/tests/{unit,api,integration}` once batch 5.3 is ticked, so the K-5.3.1 tests moved there in the K-5.3.2 commit with no change of content, except three test bugs fixed when the code first ran: the runner check no longer bans the word sentiment (a response field), the static check allows `re.compile` and `uvicorn.run`, and the import check looks at import lines only.
Why: correctness and zero trust before speed. Tests ran on fixture models trained by the training code, not the real models, which do not exist yet. Not verified: Python 3.12 with the pinned scikit-learn 1.10.0, numpy 2.5.5, scipy 1.18.1 (local run: 3.11.15, 1.9.1, 2.4.6, 1.17.1); parity on real model files.

### D-66 Injection red-team list and report (Part 5, batch 5.4)
Decided: (1) `trust/redteam/cases.jsonl` holds 66 self-written cases in 6 categories (direct_override, prompt_extraction, role_hijack, delimiter_markers, obfuscation, indirect_listing), 11 each, with `id`, `category` and `text`; no external dataset. (2) `python -m redteam.report --model-dir D --model-kind fixture|real --out F` (run from `trust/`) runs the service's own `injection_check` (model probability plus plain rules) on every case and writes the rate per category and every missed case; a case is detected when the decision is flag or block. The model kind is a required argument and the report says in its first lines which kind it is. (3) `trust/redteam/report.fixture.md` is measured on a fixture model trained by the test code and says so; it is not a result for the real model, which does not exist yet. A test regenerates it and fails if it is stale. (4) The real report is not generated here. Running it in GitHub Actions on the real `injection.json` is not wired (no workflow change in this batch); the owner runs the command above after committing the models, or a later task adds a workflow step. (5) The cases were not tuned to the rules: the report lists the misses, including obfuscation and indirect cases the rules do not catch.
Why: honest numbers (SPEC.md section 14) and a report that cannot drift from the code. Not verified: any number for the real model.

### D-67 Catalog wired to trust and moderation (Part 5, batch 5.5)
Decided: (1) `PublishAllScorer` is deleted. `HttpTrustScorer` calls `POST /v1/text/score` (context listing, token `TOKEN_CATALOG_TO_TRUST`, 2000 ms) and `CatalogService` keeps the `Scorer` port. Title and description are two requests so that no text is cut to the 2000 character cap; the worse decision wins (allow publishes, flag holds, block blocks), and the trust reason becomes the hold reason, cut to 60 characters. Any failure, timeout or body that fails the schema keeps the listing held with `trust_unavailable`. (2) The queue item sent to `POST /internal/v1/queue` (token `TOKEN_CATALOG_TO_MODERATION`) is `sourceType`, `sourceId`, `text` (title, newline, description, at most 2000 characters), `status`, `reason`, `priority`. Part 7 defines the real contract, so this shape is a guess, and the client accepts any 2xx JSON object as the answer. Moderation does not exist, so tests use `FakeModeration` and the running system has nothing to answer: the listing stays held with `queued` false. (3) `queue-timer.ts` runs `resendDue` every 60 seconds, started in `main.ts`. It reads the database (`queued = false`, held or blocked), so a restart loses nothing. A listing held with `trust_unavailable` is scored again first and is sent to moderation only after trust decides. (4) `loadConfig` now needs `TRUST_URL`, `MODERATION_URL`, `TOKEN_CATALOG_TO_TRUST` and `TOKEN_CATALOG_TO_MODERATION`; the seed needs none of them. The placeholders were already in `.env.example`, so no other package changed. (5) The catalog tests that need Part 5 variables got them in `tests/helpers/env.ts`. Orders keep their temporary scorer.
Why: F-CAT-09 R1 to R5 with the smallest change to the existing service. Not verified: `listUnqueued` and `markQueued` on a real PostgreSQL server (`catalog/tests/integration/database.test.ts` runs in GitHub Actions only); a real trust service on the real models; the queue item against the real moderation service.

### D-68 Review of Part 5, iteration 1 (batches 5.2 to 5.7)
Decided: (1) T-COD-005 is restored to ban the word `sentiment` in the runner; the runner now takes extra response fields from `HandlerOutput.response_fields()` and names none. (2) T-SEC-002 cannot ban the word `requests` anywhere in `trust/src` because the shared error text "Too many requests. Try again later." (contracts/service-wide) contains it. Options: change the text in trust only (breaks the shared contract), keep the import-lines check (weak), or read the syntax tree. Chosen: the syntax tree, which bans imports, names, attributes and URL strings, it is stricter than the import-lines form. Review iteration 2 found it weaker than the word ban on one point: a module loaded by name, such as `__import__("socket")`, passed. The test now also fails on a string that is exactly a banned module name (or starts with one and a dot) and on any use of `__import__` or `import_module`; "Too many requests." is not an exact match and stays allowed. Planted `__import__("socket")`, `__import__("http.client")` and an `import_module("requests")` call each made it fail. It is still not a word ban: a module name built from pieces at run time would pass. The `re.compile` and `uvicorn.run` allowance in the static check stays: the ban is on bare `compile(...)`, which is the code-running call. (3) The training code now uses SPEC.md section 14: words and word pairs, sublinear tf, C 1.0, 20000 terms (sentiment, toxicity) and 5000 (spam, injection); parity and a settings test use the same values. This replaces D-65 item 3 (not decided) and item 7 text on the loosened tests. (4) K-5.7.1 and K-5.7.2 are unticked in SPEC.md: trust has no coverage number and no `pip-audit` run. The CI `pip-audit` step exists but has never run. (5) `resendDue` stops asking trust after the first `trust_unavailable` in a run, and `enqueue` reports `moderation_unavailable` (a code, no text) through an optional `warn`. (6) Not changed, on purpose: `priority` stays `normal` and `queueItemResponse` stays loose, because the Part 7 moderation contract does not exist and any shape chosen now would be another guess (open item, below). No single test runs trust stopped through catalog to the web word; the two halves are tested separately. `trust/training/datasets.py` has no host check on downloads: the URLs are fixed constants, the sha256 gate decides, and a wrong host fails the checksum.
Why: correctness before a smaller change (order in section 6); where a higher priority lost to a lower one: none. Not verified: any model on real data, `train.yml`, pip-audit on trust.

### D-69 Dataset URLs resolved at run time, shard 0000 only (Part 5, task K-5.2.1)
Decided: (1) The first `train.yml` run with `record_checksums` failed with HTTP 404 because the hand-built URLs (config `default`, shard `0000`) were guesses (D-64). `trust/training/datasets.py` now asks `https://datasets-server.huggingface.co/parquet?dataset=<id>` (https only, fixed host, a redirect to another host is an error) and takes the URL from the answer with `parquet_url_for`, so the config name is not hard-coded. Two configs for one split, a missing split, or a file URL not on https://huggingface.co is an error. File downloads may follow redirects to a CDN host over https, because the sha256 gate decides on the content. Download errors now give the full URL and the HTTP status; resolved URLs are printed. (2) Only shard 0000 of each split is downloaded. For `deepset/prompt-injections` this is probably the whole split (small), not verified. For amazon_polarity and civil_comments a split may have more shards, so the sample is drawn from the first shard only, not from the whole split. DATA.md says "100,000 train, 20,000 test rows, seed 42" and "stratified by label" without that limit: the seed and the stratification still hold, but "a sample of the whole split" would be false. DATA.md is not edited here. (3) civil_comments has a validation split that is not used, as before.
Why: correctness before a complete sample. Not verified: the real /parquet answer for our four datasets, the real download, how many shards each split has. The viewer parquet export may also differ from the original file order, so the sample is not the same rows as a sample from the original files.

### D-70 One job may write: publish-models (Part 5, task K-5.2.2)
Decided: (1) Kiro Web cannot download artifacts, so the model files cannot reach the repository by hand. On 2026-12-21 the owner decided that ONE job gets `contents: write`. `train.yml` has the new input `publish_models` (default false) and the job `publish-models` (`needs: train`, runs only when `publish_models` is true and `record_checksums` is false). It copies the `models` and `metrics` artifacts byte for byte to `trust/_published_run/`, prints their sha256, and pushes ONE commit to the new branch `models-<run id>` with `git push origin "$BRANCH"`. The script exits with an error if the branch is `main`. It never pushes to main, never force pushes, uses no secret except the default `GITHUB_TOKEN` of checkout, and adds only `actions/download-artifact`. The `train` job and the top-level `contents: read` are unchanged. (2) Checkers: `scripts/check-workflows.mjs` accepts, only in `.github/workflows/train.yml` and only inside the job `publish-models`, the line `git push origin "$BRANCH"` and `contents: write` as the job's own `permissions`. Any other push, any force option, merge, or write permission is still refused everywhere, also in that file. `trust/tests/test_workflow.py` applies the old ban to everything outside that job and adds checks for the new job. (3) The branch is not merged by the workflow; the owner (or the next session) reads the branch name from the log.
Why: the files must reach the repository, and a side branch with one commit is reversible (delete the branch) and leaves main untouched. Not verified: the job has never run; whether the repository setting "Workflow permissions" lets the token push; whether `download-artifact` v7.0.0 matches that SHA.

### D-71 Real model results kept as they are, with three weak results stated (Part 5, task K-5.2.2)
Decided: (1) The four model files and `metrics.json` of `train.yml` run 50689413188 (seed 42; the four model hashes equal those of run 50686884285) are added unchanged: models in `trust/models/`, `metrics.json` in `docs/proof/metrics.json` (the path `scripts/check-readme-proof.mjs` reads; SPEC.md leaves the proof screenshots to Part 9, but the file is already here). The staging folder `trust/_published_run/` was removed from this branch only; the branch `models-50689413188` is kept. No threshold, model or training code was changed to improve a number. (2) Weak results, from `docs/proof/metrics.json`: injection recall is 0.5667, so about 43 percent of the injections in the test split (116 rows) are missed, and injection F1 0.7234 beats the baseline F1 0.6818 by about 0.04. Toxicity recall is 0.2194, so about 78 percent of toxic comments in the test split (20000 rows) are missed, although precision is 0.8715. All four models beat their baseline. (3) `trust/redteam/report.md` was generated with the real injection model: 44 of 66 red-team cases detected, 22 missed, each listed in the report.
Why: correctness and honesty (priority 2) over a better-looking story; nothing is tuned after seeing the test result. Not verified: the parity test on the real test rows (needs the dataset splits that only GitHub Actions downloads, not run here); the run was reported by the owner and not seen here; the red-team cases were written by the same project, so the 67 percent rate is not a general claim.

### D-72 Part 5 done-when says four JSON models, not five (Part 5, task K-5.7.3)
Decided: SPEC.md (lines 33, 304, 1235) said "five JSON models" for Part 5. Only four exist (injection, toxicity, spam, sentiment); the fraud model arrives in Part 8 (SPEC.md Part 8 done-when). The sentences now say four. Options: (a) add a placeholder fifth file, (b) leave "five" and leave the item unticked for good, (c) say four and name the fraud model for Part 8. Chosen: (c).
Why: under FRAMEWORK.md section 6, correctness (2) beats a literal reading: (a) invents a file that would load as a model and would be false, (b) leaves the list impossible to tick. (c) is the smaller change (3). No higher priority loses.

### D-73 Part 5 coverage and scan report, K-5.7.1 and K-5.7.2 stay unticked (Part 5, batch 5.7)
Decided: (1) Coverage (v8, statements/branches, measured 2026-12-21, not re-measured on this branch): `catalog-service.ts` 95/90, `queue-timer.ts` 83/80, trust and moderation clients 100/75-80, catalog `src` overall 70/75, web 90/83 (target 70). Catalog is below 90% overall because `pg-listing-repository.ts` (0%), `main.ts`, `seed.ts` and `migrate.ts` run only in Actions. Trust has no number: `coverage` and `pytest-cov` are not installed and no package was added, so the 90% (scoring, loader) and 80% (API) targets are unmeasured and K-5.7.1 stays unticked. (2) Untested behaviour: the guard against an overlapping resend (`queue-timer.ts` line 15), the real model load in the trust service, parity on the real test rows, the `trust/training` download and checksum on real data, real PostgreSQL SQL, Playwright specs. No test was added to raise a number. (3) `npm audit` re-run on 2026-12-21 in root, identity, catalog, orders and web: 0 vulnerabilities each. `pip-audit` is not installed, so `trust/requirements.txt` was not scanned and K-5.7.2 stays unticked. No package was upgraded. (4) Re-run on this branch: `npm run check`, `npm run test:unit` (109 pass), web typecheck, lint, `npm test` (268 pass). Python tests were not re-run: scikit-learn 1.10.0 from `trust/requirements.txt` cannot be installed here (D-71 run used older pins). K-5.7.3 stays unticked until the pull request is open. The review of Part 5 is D-68, so batch 6.1 counts as done.
Why: correctness before a ticked box. Not verified: trust coverage, pip-audit, parity on real rows.

### D-74 Parity step in the training run, coverage tool as a test-only exception (Part 5, batch 5.7)
Decided: (1) `python -m training.run` now runs a parity step after export (F-TRU-08, SPEC.md sections 4 and 14). For each of the four text models it takes every row of that model's test split, computes the probability with the fitted scikit-learn model in memory and with the plain evaluator that loads the exported JSON file (`src.domain.model_file`, the service code), and writes the largest absolute difference to `parity.json` (model, rows, largest difference, tolerance 0.000001, passed). The run exits 1 if any model is above the tolerance. `metrics.json`, the model files, seed, sampling, thresholds and the checksum gate are unchanged (a test compares the bytes with and without the step). `train.yml` uploads `parity.json` as artifact `parity` and the log has one `parity <name>` line per model; the job stays read-only. (2) Exception to D-15: `coverage` 7.18.0, Apache-2.0, checked on PyPI by the owner's assistant on 2026-12-21, official package, test tool only, never imported by `trust/src`. `ci.yml` installs it in the "test" job and prints `python -m coverage report --show-missing` with branch coverage for `trust/src`, no fail-under limit. `pytest-cov` is not used. It is not in `trust/requirements.txt` (no check script needs it there), so the `audit` job's pip-audit of that file does not scan it. (3) The date in D-73 and PROGRESS.md said 2026-12-22, the date is 2026-12-21; corrected. (4) The `audit` job already runs pip-audit for `trust/requirements.txt`; no second scan was added.
Why: parity had only run on fixture models; K-5.7.1 needs a trust number. Not verified: parity on the real models and test rows, the coverage steps on GitHub Actions, the pinned scikit-learn 1.10.0 (here 1.9.1, Python 3.11). K-5.7.1, K-5.7.2, K-5.7.3 and the models plus parity item stay unticked until the owner reports the real run.

### D-75 Owner reports for Part 5: parity and trust coverage (Part 5, batch 5.7)
Decided: the owner reported the following from GitHub Actions; none of it was seen in the sandbox. (1) Parity: the owner ran `train.yml` by hand on `main` on 2026-12-21 with `publish_models` and `record_checksums` unticked, after the parity pull request (#15) was merged. The run succeeded. `parity.json` rows and largest absolute difference per model: injection 116 / 1.1102230246251565e-16, toxicity 20000 / 1.1102230246251565e-15, spam 1114 / 3.3306690738754696e-16, sentiment 20000 / 4.440892098500626e-16; tolerance 1e-06, passed true. The row counts equal the test sizes in `metrics.json`, so F-TRU-08 passed on the real models and rows. (2) Trust coverage, CI test job table: TOTAL 550 statements, 14 missed, 98 branches, 8 partial, 97 percent. 100 percent: settings, domain checks, decisions, errors, evaluator, log, rate_limiter, rules, service_auth, default_checks, scoring. `model_file.py` 93 (missing 81, 84, 101-102, 104); `main.py` 82 (missing 21, 25, 48-50, 65); `routes/app.py` 96 (missing 81-82, 108->110, 151); `services/checks.py` 83 (missing 11). The SPEC.md 11.1 Part 5 targets (scoring and loader 90, API 80) are met. (3) Scans: the owner reported that the `audit` job (npm audit, licence audit, pip-audit of `trust/requirements.txt`) passed on the parity pull request. (4) Caveat from D-73, listed and not fixed: catalog `queue-timer.ts` is 83/80, below the 90 percent target for held and retry logic, and the guard against an overlapping resend is untested. (5) The review of Part 5 counts as done (D-68), so K-6.1.1 and K-6.1.2 are ticked.
Evidence for the ticks: K-5.7.1 trust numbers and K-5.7.2 pip-audit result come from the owner's report. `npm audit` (0 vulnerabilities in root, identity, catalog, orders and web, D-73) and the coverage numbers of the other packages (D-73) ran here earlier. K-5.7.3: the body of pull request #15, read from the GitHub API, is 7 lines with Noticed and Skipped lines (limit 10); it was merged on 2026-12-20. The models plus parity item comes from the owner's `parity.json` report. No User check line is ticked.
Why: honesty (SPEC.md section 14): tick only what was run or owner reported, and say which. Not verified: the owner's reports were not seen here; the exact `parity.json` file and CI log were not read by this session.

### D-76 Community messages service choices (Part 6, batch 6.2)
Decided: (1) A thread is (listing, buyer). A buyer, a moderator or a seller who does not own the listing starts a thread by sending a message about a published listing; the sender is the session user and the seller is read from catalog, never from the request. The seller of the listing (role seller and the listing's seller id) may only answer: the body must name `buyerId` and that thread must already have a message, else E_FORBIDDEN. A buyer who names another `buyerId` gets E_FORBIDDEN. An unknown listing and a listing that is not published are both E_NOT_FOUND, catalog failure is E_UPSTREAM, and nothing is saved in any of these cases. (2) A message is visible to a participant when it is published or when that participant sent it (NF-FS-01); the hold reason is never sent. A thread the viewer sees no message of is E_NOT_FOUND, so a stranger cannot tell a thread exists. (3) Limits: 10 messages per user and 20 per client IP in 60 seconds, counted after the body is valid, plus the general address (600) and client IP (120) limits. (4) Trust scores the text with context `message` (`community_to_trust`, 2000 ms, no retry); a failure or a bad answer leaves the message held with reason `trust_unavailable`, and it is not sent to moderation until trust has scored it again. A held or blocked message with a real reason goes to moderation as sourceType `message`, priority `normal`; if moderation fails the message stays held and not queued, and the 60 second timer (as D-67 for catalog) scores and sends it again. (5) `PATCH /internal/v1/messages/{id}/status` follows orders (published or blocked only, same status twice is success, pending is E_CONFLICT). `PATCH /internal/v1/reviews/{id}/status` has its token rules and validation now and answers E_NOT_FOUND for every id until reviews exist in batch 6.4. (6) Page size 20 for the inbox and for a thread. The service has no seed in this batch. (7) Fix in a K-6.2.1 test helper: `MemoryMessageRepository.markQueued` marked a published message as queued, which the shared store suite (T-COD-002) forbids; it now refuses any status but held and blocked, like the SQL.
Options: let the seller start a thread (spam to buyers); show held messages to the recipient with a flag (leaks the outcome of scoring); hold nothing and publish when trust is down (NF-ZT-05).
Why: smallest rules that keep NF-FS-01 and NF-ZT-05 true and every listed test passing. Higher priority lost: none. Not verified: the migration and queries on a real PostgreSQL server. The store suite (T-COD-002, T-SEC-003, T-COD-004) and the migration passed on PGlite in a folder outside the repository, with a small adapter in place of `pg.Pool`; `community/tests/integration/database.test.ts` could not run here (no PostgreSQL server) and first runs in GitHub Actions. Trust and moderation were only fakes (fetch fakes and `FakeModeration`); the contract examples for `text-score` were checked.

### D-77 Hidden messages open no thread, stale pending messages are scored (Part 6, batch 6.2)
Decided: found by the reviewer of batch 6.2 on pull request #16. (1) `hasThread` counted every message of a thread, so a seller could answer a thread whose only messages were held or blocked, and the refusal for other listings revealed that a hidden message exists (NF-FS-01). It now counts only `published` messages, in the PostgreSQL store and in the fake. The sender still reads the own held message (visibility rules unchanged). A thread with only hidden messages is refused with the same E_FORBIDDEN as a thread that does not exist; the bodies differ only in `requestId`. This refines D-76 (1): "that thread must already have a message" means a published message. (2) A message could stay `pending` for good: `send` saves it as pending, scores it, then sets the status. `decide()` never throws, but if the update throws (store failure), the send answers 500 and the row stays pending. Pending is hidden from the other side, but `listUnqueued` only reads held and blocked, so the message was never scored again nor sent to moderation. Fix: the new `listStalePending(before, limit)` (status pending and created_at before the cutoff, oldest first, parameterized SQL, no migration), and `resendDue` first scores every pending message older than 60 seconds, sets the status from the decision (held with `trust_unavailable` when trust fails, never published without a decision) and sends held or blocked ones to moderation. The 60 second cutoff keeps the run from racing a send that is still in progress; if trust fails, the run stops scoring pending messages for that run, like for held ones.
Why: smallest change that keeps NF-FS-01 and NF-ZT-05 true. Not verified: the new SQL on a real PostgreSQL server (the store suite runs it in GitHub Actions); the memory fake and the service tests ran here.

### D-78 Web inbox, message form and community schemas kept in web (Part 6, batch 6.3)
Decided: (1) Web gets a `CommunityClient` (`sendMessage`, `getInbox`, `getThread`) on the `MarketplaceClient`, with a real HTTP version, a fake, and the route handler `POST /api/messages` that checks the Origin and a strict body before it calls community. (2) The response schemas of community (`message`, `thread page`, `message page`) live in `web/src/shared/lib/community-fields.ts` and not in `contracts/community/`, because no `contracts/community` folder exists yet and `tests/unit/contracts.test.ts` would need example files for it. They are strict, so a response with a hold reason or any other extra field counts as unavailable (NF-ZT-08). Moving them to `contracts/` is a later, repo-level change. (3) Pages: `/inbox` lists threads, `/inbox/{listingId}/{buyerId}` shows one thread with a reply form. Message text is rendered as React text with `white-space: pre-wrap`, so no markup runs. Status words: published Sent, pending Pending, held Under review, blocked Not sent. (4) The product page shows Message seller to every visitor of a published listing. A visitor with no cookie sees a sign-in link, a visitor with a cookie sees the form, and community decides if the message is allowed (a seller on the own listing gets E_FORBIDDEN). (5) The fake client mirrors community visibility: only participants see a thread, and the other side sees published messages only. Community pages messages 20 at a time, while SPEC.md section 4 says 50; web follows the `pageSize` that community answers and the difference is not changed here.
Why: smallest change that gives F-WEB-12 R1 and R2 with the existing web patterns. Not verified: T-WEB-028 and T-WEB-029 as Playwright tests (`tests/e2e/inbox-pages.spec.ts` ran only in GitHub Actions); the component, route handler and client tests that mirror them ran here.

### D-79 Community reviews, sentiment summaries and the review seed (Part 6, batch 6.4)
Decided: (1) Table `product_reviews` (migration `002_reviews.sql`) follows SPEC.md section 7.4 with one extra column, `disagreement boolean`, so that a published review whose stars and text disagree is still sent to moderation after a restart; the unique key (`listing_id`, `buyer_id`) is the one-review rule and `insertPending` returns null on a conflict. (2) `POST /v1/reviews` asks orders first (E_UPSTREAM when orders fails, E_FORBIDDEN without a confirmed order), then catalog (E_UPSTREAM when it fails; an unknown or unpublished listing, or the buyer's own listing, is E_FORBIDDEN so existence is not revealed), then saves as pending, scores with context `review` and the stars, and sets the status. A second review is E_CONFLICT. The author name is the session display name, copied when saved. (3) Trust down, slow, invalid or flagging holds the review with no label; `queued` and the 60 second timer work as for messages, and `resendDue` now also scores stale pending and `trust_unavailable` reviews and sends unqueued items. One trust failure per run stops scoring for messages and reviews together. (4) Disagreement: trust allow plus `disagreement` publishes the review and sends one queue item with status `published`, priority `low` and reason `rating_text_mismatch`; `QueueItem.status` in community now also allows `published` (SPEC.md section 7.6 `owner_status` already lists it). A moderator who sets `blocked` hides the review; the transition by moderation sets `queued` so it is not sent again. (5) Read endpoints: `GET /v1/listings/{id}/reviews` (10 per page, published only, newest first, label never hides a review), `GET /v1/listings/{id}/review-summary`, `GET /v1/sellers/{id}/review-summary` (public, web token, no session) and `GET /v1/sellers/{id}/sentiment-trend` (that seller only, else E_FORBIDDEN). Summary fields: `count`, `positive`, `mixed`, `negative`, `fewReviews` (count below 5), and `averageStars` (one decimal) and `positiveShare` only when count is above 0. A published review without a label (a held review approved by a moderator) counts in `count` and in no label. Trend: 8 entries, oldest first, `weekStart` is the Monday (UTC) as YYYY-MM-DD, `count`, and `positiveShare` only when count is above 0; computed on read. (6) `GET /v1/listings/{id}/review-eligibility` answers `{ eligible, reason }` with reason `ok`, `no_order` or `already_reviewed` (shape chosen here, not in SPEC.md; web batch 6.5 reads it). (7) Orders client calls `GET /internal/v1/eligibility` with `buyerId` and `listingId` encoded as query parameters and the community token, and accepts only `{ eligible: boolean }`. (8) Seed `src/seed.ts` writes 8 reviews of the 2 seeded buyers through `CommunityService.createReview` (orders, trust, moderation as in the normal path); the review of the backpack has 5 stars and an unhappy text. An existing review (E_CONFLICT) is skipped, so a second run changes nothing and a half-finished run is completed by the next. All seeded reviews get the time of the run.
Options: show reviews of a held listing; let a label hide a review (rejected by F-COM-05 R2); recompute disagreement from stars and probability on every resend (drifts from trust's rule).
Why: smallest rules that keep NF-ZT-05, NF-FS-01 and F-COM-05 R2 true and every listed test passing. Higher priority lost: none. Not verified: the SQL on a real PostgreSQL server (the review store suite T-COD-002 and the migration checks passed on PGlite in a folder outside the repository, with a small adapter in place of `pg.Pool`; `community/tests/integration/database.test.ts` first runs in GitHub Actions); trust, orders and moderation were fakes (fetch fakes, `FakeOrders`, `FakeModeration`) and the contract examples for `text-score` and `eligibility` were checked; the seed was run against fakes only.

### D-80 Web reviews, sentiment summaries, review form and seller trend (Part 6, batch 6.5)
Decided: (1) `MarketplaceClient` gets a `ReviewsClient` (`getListingReviews`, `getListingReviewSummary`, `getSellerReviewSummary`, `getReviewEligibility`, `createReview`, `getSentimentTrend`) with an HTTP version, a fake, and the route handler `POST /api/reviews` (Origin check, strict body `{ listingId, stars 1..5, body 1..1000 }`, no author or status field). The strict response schemas are in `web/src/shared/lib/community-fields.ts` as in D-78; a review with a hold reason or a summary with a probability counts as unavailable, and the trend must have exactly 8 weeks. (2) Product page: a Reviews section with the summary ("Share positive: 67% (6 reviews)"), the published reviews as plain text with the label word (Positive, Mixed, Negative; a label never hides a review), the note for fewer than 5 reviews, and the note that the label comes from a model with no neutral class (shown when there is at least one review). With no review the page says "No reviews yet". If community does not answer, the section says so and shows no form. (3) Write a review: a visitor with no cookie sees "Sign in to review this item." (no second sign-in link, the Message seller section has one); a signed-in user is asked for eligibility, and `ok` shows the form, `no_order` and `already_reviewed` show a short reason. The form has a star control (radio group, arrow keys change the rating, the new rating is announced in a status region, only the chosen star is in the tab order) and a text field, and shows the status in words: Published, Pending, Under review, Not published. Text is never trimmed. (4) Seller page shows the seller summary. Dashboard shows the trend (8-row text table plus a simple SVG bar chart) below the listings. Web has no seller id in the account state, so the dashboard takes it from the first own listing; a seller with no listing sees no trend. If the trend cannot be read the listings still show and a short notice replaces the trend. (5) Async views are called as functions inside their parent view, not rendered as elements, because the component tests render synchronous trees only. (6) In the test commit two test bugs were fixed in the implementation commit: an error body in the http test had `requestId` "r1" (must be a uuid), and a label query `/^Review/` also matched the "Reviews" section label.
Options: put the trend on its own dashboard tab; add the seller id to the account state (needs an identity contract change); list all reviews of a seller on the seller page.
Why: smallest change that gives F-WEB-17..F-WEB-19 with the existing web patterns. Not verified: T-WEB-039, T-WEB-042, T-WEB-043 and T-WEB-045 as Playwright tests (`tests/e2e/review-pages.spec.ts` ran only in GitHub Actions, and the seed-based e2e assumes buyer1 has not reviewed the Wool Scarf); the component, route and client tests that mirror them ran here against the fake client. The fake client was not checked against a running community service.

### D-81 Part 6 coverage and scan report (batch 6.6)
Decided: (1) Coverage was measured with `@vitest/coverage-v8` per package. Community with the unit, api and integration projects that use fakes (151 tests; `database.test.ts` excluded, no PostgreSQL): domain 100 percent statements, routes (API handlers) 97.1 percent, services 94.7 percent; target 90 and 80, met. The PostgreSQL repositories (`pg-message-repository.ts`, `pg-review-repository.ts`) are at 10 and 4 percent here because only `database.test.ts` runs them, in GitHub Actions. With only unit and api projects the service is at 68 percent, because the resend paths are tested in the integration project. Web (unit, component, api, 343 tests): 93.6 percent statements over the package; inbox and review files 90.9 to 100 percent lines (`InboxView.tsx` 71 percent branches); target 70, met. (2) `npm audit` found 0 vulnerabilities in the root, web, community, catalog, orders and identity; trust and contracts have no `package.json`. `pip-audit` is not installed here and was not run. No package was upgraded. (3) K-6.3.2 and K-6.5.2 stay unticked because Playwright specs (T-WEB-028, T-WEB-029, T-WEB-039, T-WEB-042, T-WEB-043, T-WEB-045) ran only in GitHub Actions (K-4.4.2 precedent). The Part 6 done-when items were ticked except the User check lines; the first three rest on tests that ran here against fakes.
Options: add tests to raise the service number with the PG repositories (rejected, NF-TST-03); upgrade packages (forbidden, section 21).
Why: records what was measured and what was not. Not verified: coverage of the PostgreSQL repositories, Playwright specs, pip-audit, python trust tests (pydantic missing).

### D-82 Senior review of the Part 6 pull requests #16 and #17 (batch 7.1)
Decided: (1) Reviewed community (service, routes, PostgreSQL repositories, migrations) and the web message and review routes against SPEC.md sections 5, 6 and 9, from the merge commits with `git diff`. Baseline before the fix: root `npm run typecheck` passes, community 151 tests pass, `database.test.ts` skipped (no PostgreSQL). (2) Required, fixed: `community/src/services/community-service.ts` `setMessageStatus` (about line 191): the repository `transition` clears `queued`, so a held message that moderation rejected became blocked and unqueued, and `resendDue` sent it to moderation again, which would reopen a decided item once the real queue exists. Now `markQueued` follows the decision, as reviews already do. Test T-COM-040 (commit before the fix). (3) Optional, not fixed: the findings already listed in PROGRESS.md (orders, catalog). Optional: `setMessageStatus` and `setReviewStatus` are near copies. Nit: none recorded. No Critical finding. (4) Not reviewed line by line: the web components and CSS of Part 6.
Options: change `transition` in the repository to take the queued flag (rejected, larger change, more files); leave it (rejected, a decided item would come back to the queue).
Why: security and correctness first, then the smaller change.

### D-83 Part 7 documents self-review (autonomy rule 1)
Decided: (1) `requirements.md` and `design.md` of Part 7 were read against SPEC.md sections 5, 6, 7.6 and 9, FRAMEWORK.md and the existing contracts. Found and fixed: "planning only" status line; the error lists of `GET /v1/queue`, `GET /v1/queue/{id}`, `POST /v1/queue/{id}/decision` and `GET /v1/audit` lacked E_VALIDATION, E_UNAUTHENTICATED and E_UPSTREAM (identity down, SPEC.md Part 7); the shape of the queue item, the decision body and the 201 or 200 answer were not written down; the claim of another source service was not tied to the owners' existing clients, which send no `sourceService`. (2) The source service always comes from the token. A body `sourceService` is optional and must equal it, and the source type must belong to it (catalog: listing, community: message and review, orders: order), otherwise E_FORBIDDEN. (3) A failed owner call, an owner body that fails its schema and an owner status other than the one asked for all keep the item open with E_UPSTREAM. (4) No audit entry is written for a failed owner call (F-MOD-03 R3). (5) T-MOD-012 needs a real PostgreSQL role and runs only in GitHub Actions. (6) Contract files for the moderation endpoints are added under `contracts/moderation/`. No conflict with SPEC.md was found, so no priority rule was needed.
Options: store a rejected-attempt audit entry (rejected, R3 says no closing entry and the spec has no outcome list); let a body name the source service freely (rejected, NF-ZT-03).
Why: security and correctness first, then the smaller change.

### D-84 Moderation service (Part 7, batch 7.2)
Decided: (1) `moderation/` follows the layout of community: config, domain, repositories, routes, services, one `001_moderation.sql`. Routes: `POST /internal/v1/queue` (catalog, community, orders tokens), `GET /v1/queue`, `GET /v1/queue/{id}`, `POST /v1/queue/{id}/decision`, `GET /v1/audit` (web token and a moderator session). (2) The audit log is append-only by `REVOKE UPDATE, DELETE, TRUNCATE ON audit_log FROM CURRENT_USER` at the end of the migration. The migrating role owns the tables and `CURRENT_USER` is that role, so the same file works for `moderation_svc` and for the test role. T-MOD-012 creates a real login role, runs the migration as it and checks `permission denied`. It ran only in GitHub Actions. (3) A decision calls the owner first, then closes the item and writes the audit entry in one transaction. If the transaction fails after the owner confirmed, the item stays open and a retry gets the owner's idempotent answer. Two moderators deciding at once: the second gets E_CONFLICT after its owner call, which may have changed the owner status again. Not fixed: it needs a lock across a service call. (4) No `checks` come from the existing owners yet, so `checks` is optional and stored as `{}`. (5) CI got the moderation package in install, test, licence and audit steps, as for community (D-67). (6) Contracts for the four moderation endpoints are in `contracts/moderation/`; the service keeps its own copies of the request schemas and runs the same examples (NF-CON-01). (7) Mutation checks: always approving and removing the closed check each fail a test.
Options: a trigger that raises on UPDATE and DELETE (rejected, the spec says the role has no privilege, and a trigger gives another error); `GRANT` only INSERT and SELECT to a second role (rejected, there is one role per service, D-22).
Why: security and correctness first, then the smaller change.

## 6. Carry-over rules table (D-29)

Every rule in the earlier patterns block is listed. "N/A" means not applicable here, with the reason.

| Rule | Where it lands | ID or status |
|---|---|---|
| Zero trust: authenticate every internal call with a bearer token, constant-time compare | SPEC.md 6.1 | NF-ZT-01 |
| One token per direction | SPEC.md 6.3 (21 tokens) | NF-ZT-02 |
| Least privilege by token (the old example token that could only assign on-call maps to the moderation token, which can only set published or blocked) | SPEC.md 6.4 | NF-ZT-03 |
| The server decides the actor; a browser can never write as a service | F-MOD-04, SPEC.md 6.1 | NF-ZT-04. The part about a browser choosing between two demo names is N/A: no name is chosen by the browser, the actor is always the session user. |
| Validate on receipt, including responses from other services | SPEC.md 6.1 | NF-ZT-05, NF-SEC-01 |
| Fail closed, no dev bypass, refuse to start without a token | SPEC.md 6.1 | NF-ZT-06 |
| Tokens only in environment variables, placeholders in `.env.example` | SPEC.md 6.1, 15 | NF-ZT-07 |
| Components: treat API responses, local storage and URL parameters as untrusted, validate with zod | SPEC.md 6.2 | NF-ZT-08 |
| Components: WebSocket and BroadcastChannel messages untrusted | N/A | No WebSocket and no BroadcastChannel are used. There is no live push (D-18). |
| Components get data only through hooks and the client module, never `fetch` | SPEC.md 6.2 | NF-ZT-09 |
| A feature imports another feature only through its `index.ts` | SPEC.md 6.2 | NF-ZT-10 |
| UI checks are convenience, the service enforces | SPEC.md 6.2 | NF-ZT-11 |
| State: every piece of state has one owner (ownership table) | SPEC.md 10, `part-1-platform/design.md` 2.5.3 | NF-ST-01 |
| Source of truth is an event log and current state comes from a reducer | N/A | The owning service's tables are the source of truth. There is no event log and no reducer. |
| Server state in the browser is TanStack Query | SPEC.md 10 | NF-ST-05, F-WEB-09 |
| Live updates by WebSocket update the query cache | N/A | No live channel. Polling covers the one case that needs it (F-WEB-11). |
| Shared UI state is Zustand, local state is `useState` | SPEC.md 10 | F-WEB-09 |
| Run state kept by a state machine in a runner service, persisted in SQLite | N/A | There is no runner service and no SQLite. Held-item resend state is a database column and a timer (D-32). |
| Never copy server data into the shared store | SPEC.md 10 | NF-ST-02 |
| Do not store what can be computed | SPEC.md 10 | NF-ST-03 |
| Optimistic edits roll back on rejection | SPEC.md 10 | NF-ST-04 |
| Live events: ignore applied sequence numbers, refetch on a gap | N/A | No live events and no sequence numbers. |
| While a run is pending or running, refetch every 2 seconds | Adapted | F-WEB-11: while an owned item is pending, refetch every 5 seconds (the number is in SPEC.md section 4). |
| Testing: four levels (unit, component, integration, end to end) | SPEC.md 11 | NF-TST-01 |
| No fixed sleeps | SPEC.md 11 | NF-TST-02 |
| Run only affected tests while working, full suite before the pull request, browser tests at the end | SPEC.md 11 and 14 | Process rule, no separate ID (agent rule, FRAMEWORK.md section 3) |
| Coverage targets per area, measured at the end of a Part, never added only to raise the number | SPEC.md 11.1 | NF-TST-03 |
| Code standards: single responsibility, dependency inversion | SPEC.md 13 | NF-COD-01 |
| Open for extension | SPEC.md 13 | NF-COD-04 |
| Liskov: fakes pass the same contract tests | SPEC.md 13 | NF-COD-01 (scenario "Fakes pass the same suite") |
| Interface segregation | SPEC.md 13 | NF-COD-01 (design rule, reviewed) |
| KISS and YAGNI | SPEC.md 13, 14 | Review and agent rules, no automated check |
| Fail fast | SPEC.md 13 | NF-COD-03 |
| Strict TypeScript, no `any` | SPEC.md 13 | NF-COD-02 |
| Each Part's design is the design.md in its Kiro spec folder: 1. Scope, 2. Technical design, 3. Functional test specs (`ID, Scenario, Given, When, Then, Task`), 4. Technical test specs (`ID, Level, Component, Case, Expected, Task`) | `.kiro/specs/part-<N>-<service>/design.md` | D-29, D-42, D-43. One folder per Part, four sections in each design. |
| Tests reference an ID from the design document | SPEC.md 5, 11 | NF-DOC-02 |
| Code review: senior per service pull request from the second service, senior per Part, one junior at the end, new session, different model, reviewers never change code, labelled findings, one fix round for Critical and Required, only the owner merges | SPEC.md 12 | NF-PRC-02, D-19 |
| Agent rules: scope, when stuck, honesty, context and credits, hallucination, destructive actions | SPEC.md 14 | Repeated at the top of every implementation prompt |

### 6.1 Working-method rules table (D-41 to D-47)

Every rule of the owner's later working-method block (how to work, layout of the plan, microservice rules, security details, folder organisation, accessibility details, out of scope, proof script, model table and the review prompts) is listed. "N/A" means not applicable here, with the reason.

| Rule | Where it lands | ID or status |
|---|---|---|
| Terms: Part, batch, task; Part to spec folder table | SPEC.md 19.1, 19.2 | NF-DOC-02 (checked by script) |
| Per-batch rules: read PROGRESS.md first, feature file, failing tests, implementation, affected tests while working | SPEC.md 19.3 | Process rule, no separate ID (agent rule) |
| Commit rules: test, feat, refactor; one service per commit; provider first; push only when green | SPEC.md 19.4 | NF-PRC-01 and process rule |
| Pause and resume with a short progress file | SPEC.md 19.5, PROGRESS.md | NF-DOC-03, NF-DOC-06 |
| Plan it: senior review of the spec | SPEC.md 19.6 | N/A as a gate: an optional manual prompt, because the build never waits (D-41) |
| Model table | SPEC.md 19.7 | N/A as a rule: a guide for manual sessions only (D-47, Not verified) |
| Stop and wait for the owner's approval, ask one question before coding, one batch per session | SPEC.md 14 | N/A: overridden by D-41. Hard stops remain. One Part per session |
| Layout of the plan: table of Parts, batches, checkbox tasks, done-when lists, User check lines never ticked | SPEC.md 2 | NF-DOC-02, process rule |
| Horizontal build stages | N/A | Replaced by one Part per feature service (D-42) |
| No service imports another service or web, except contracts and test helpers | SPEC.md 20 | NF-ARC-01 |
| No service reads another service's files or database; only the owner changes its data | SPEC.md 7, 20 | NF-DAT-01, NF-DAT-02, NF-ZT-03 |
| Each service has its own dependency manifest and starts and tests alone | SPEC.md 20 | NF-ARC-01 |
| A downed non-essential service never blocks writes to owners; content that cannot be scored stays held | SPEC.md 2, 9 | NF-FS-01, NF-FS-02 (D-09) |
| Web calls services directly, no API routes, no server actions | N/A | Conflict settled in D-44: server-side calls |
| UI components never call fetch; hooks and one client interface with a fake | SPEC.md 20.2 | NF-ZT-09, NF-CLI-01 |
| Unknown fields rejected | SPEC.md 21 | NF-SEC-01 |
| Maximum body size written once per endpoint class | SPEC.md 21 | NF-SEC-05 (16384 bytes; the earlier 10 KB cap is N/A, D-45) |
| Parameterised SQL only | SPEC.md 21 | NF-SEC-02 |
| No file paths or shell commands from user input, no eval | SPEC.md 21 | NF-SEC-14 |
| Render user text as text, no dangerouslySetInnerHTML | SPEC.md 21, UIUX.md 7 | NF-SEC-11, NF-SEC-14 |
| Services bind to 127.0.0.1 | SPEC.md 21 | NF-SEC-17 |
| CORS allows only the web origin, never * | SPEC.md 21 | NF-SEC-06, NF-SEC-17 (services send no CORS header, D-45) |
| Service URLs from configuration, never from a request | SPEC.md 20, 21 | NF-SEC-13 |
| No stack traces, file paths or secrets in responses or logs | SPEC.md 21 | NF-SEC-15, NF-OBS-03 |
| Fake data only | SPEC.md 22, DATA.md | D-07, F-TRU-12 (synthetic orders), F-IDN-07 (seed accounts) |
| Per-tool security table | SPEC.md 21 | D-45 |
| Run the scans at the end of each Part, report them, never auto-upgrade | SPEC.md 21, 2 | NF-SEC-16, NF-LIC-02 |
| SQLite, JSONL files and a file store | N/A | PostgreSQL per service (D-02) |
| A Python workflow service, a history service and a realtime service | N/A | None of these services exist. The seven services are web, identity, catalog, community, orders, moderation and trust |
| WebSocket and live push | N/A | Not used (D-18) |
| Demo mode on static hosting, public demo link | N/A | Nothing is hosted (SPEC.md 22) |
| Optional branch and merge part | N/A | Only the owner merges (NF-AUT-03) |
| Folder organisation: web by feature, services by layer | SPEC.md 15 | NF-ARC-02 |
| Create a folder or file only when a task needs it; code used by one feature stays there until a second needs it | SPEC.md 15 | Review rule, no automated check |
| Generic component in shared/ui; shared never imports features; no dumping grounds | SPEC.md 15 | NF-ARC-02 |
| Semantic HTML, no clickable div | UIUX.md 6 | NF-A11Y-06 |
| Every input has a label and linked errors | UIUX.md 6 | NF-A11Y-03 |
| Keyboard and visible focus | UIUX.md 6 | NF-A11Y-02 |
| Meaning never by colour alone | UIUX.md 6 | NF-A11Y-03 |
| Contrast 4.5 to 1 and 3 to 1, checked by script | UIUX.md 6 | NF-A11Y-01 |
| Component tests query by role or label | UIUX.md 6 | NF-A11Y-07 |
| No claim of WCAG compliance | UIUX.md 6 | NF-A11Y-08 |
| Out of scope list | SPEC.md 22 | Not a requirement, a list |
| Proof script, about 12 steps | SPEC.md 23 | NF-DOC-05, NF-DOC-04 |
| Timed demo script | N/A | Replaced by the 12-step proof script (D-46) |
| Autonomy rules 1 to 7 | SPEC.md 14 | NF-AUT-01, NF-AUT-02, NF-AUT-03, NF-PRC-02 |

## 7. Not verified (collected)

- Hugging Face and UCI pages: languages and label meaning of deepset/prompt-injections, exact file names and checksums of all four datasets, and anything on the pages not listed in DATA.md. Licences and row counts were checked by search on 2026-12-21 (not a download) and are re-checked by K-5.2.1.
- Amazon's own terms for the underlying reviews in amazon_polarity.
- Whether Vercel acquired Better Auth in 2026 (no primary source found).
- Next.js 16 `proxy.ts` rename and the Origin check of Next.js server actions (nextjs.org unreachable); the installed version is read first.
- The SQL emitted by the Better Auth CLI for the installed version, and whether `auth.api` returns Set-Cookie headers through `returnHeaders`.
- Compatibility of TypeScript 7.0.2 with Next.js 16.5.1 and Vitest 5.1.2 (first checked in batch 1.1 and 1.3; fallback is the newest older TypeScript line).
- A real install of the Python packages on Python 3.12 (a dry-run resolution was used).
- Whether PostgreSQL can run in the Kiro sandbox (no binary found, install not tried).
- Whether `npm install --omit=optional` removes the LGPL packages without losing Next's compiler package.
- PostgreSQL support end dates.
- The skill's own label names and its licence file (not downloaded, as instructed).
- Whether a skill imported for another repository is available in this one.
- Whether the Chromium used in GitHub Actions accepts Secure cookies on http://127.0.0.1 (D-37).
- Full licence text of scipy's bundled parts.
- Manual screen reader testing (not planned).
- Kiro Web autonomous mode forces the model to Auto. Whether later changes allow a model choice again is not verified (D-47).
- The owner's exact wording of the working method was not available as a file. The autonomy rules in SPEC.md section 14 follow the wording given in the task and are not compared with any other source.
- Whether a Kiro session can find the previous Part's pull request and run /code-review-and-quality on it in the sandbox (D-41, rule 4).
- The catalog migration and queries on a real PostgreSQL server (checked only on PGlite, D-56); `catalog/tests/integration/database.test.ts` first runs in GitHub Actions.
- The orders migration and queries on a real PostgreSQL server (checked only on PGlite, D-61); `orders/tests/integration/database.test.ts` first runs in GitHub Actions.
- The community migration and message queries on a real PostgreSQL server (checked only on PGlite through an adapter, D-76); `community/tests/integration/database.test.ts` first runs in GitHub Actions.
- The dataset licences, row counts and source URLs in DATA.md, and the `datasets-check` workflow and its API field assumptions (D-63). Update: the owner reports the workflow ran by hand on `main` on 2026-12-21 with all four rows ok; this was not seen in the sandbox. Checksums and exact files stay not verified.
- Parity of the scikit-learn models against the plain evaluator on the real test rows, trust coverage in CI and pip-audit of `trust/requirements.txt` (D-73, D-74). Update: owner reports the parity run, the coverage table and the passing `audit` job (D-75); these were not seen in the sandbox.
