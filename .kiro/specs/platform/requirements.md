# Platform (repository, contracts, CI, checks): requirements

Requirements follow FRAMEWORK.md section 2.1. Contracts, error codes, constants and the zero trust tables are defined once in SPEC.md and are not repeated here. Status: planning only, nothing is built.

### NF-A11Y-01: Colour contrast by script   (Part 1)

- R1. EVERY text and component colour pair in UIUX.md SHALL be checked by a script using the WCAG relative-luminance formula, and the build SHALL fail below the stated ratio.

Out of scope: nothing beyond what the lines above state.

### NF-COD-02: Strict TypeScript   (Part 1)

- R1. EVERY TypeScript package SHALL use strict true and SHALL NOT use any, and THE Python service SHALL use type hints and pydantic models.

Out of scope: nothing beyond what the lines above state.

### NF-CON-01: Contracts and contract tests   (Part 1)

- R1. EACH service endpoint SHALL have a zod schema and valid and invalid example files in contracts/, and both caller and callee SHALL pass them in contract tests.

Out of scope: nothing beyond what the lines above state.

### NF-DOC-01: README proof check   (Part 1)

- R1. A script SHALL check that every image and number the README quotes exists in a file in the repository, and the README SHALL say Proof: not added yet until then.

Out of scope: nothing beyond what the lines above state.

### NF-DOC-02: Documentation consistency   (Part 1)

- R1. A script SHALL check IDs, trace rows, tasks, error codes and shared numbers across the documents.

Out of scope: nothing beyond what the lines above state.

### NF-DOC-03: Progress file size   (Part 1)

- R1. PROGRESS.md SHALL have 25 lines or fewer.

Out of scope: nothing beyond what the lines above state.

### NF-LIC-01: Licence audit   (Part 1)

- R1. A plain script SHALL check every installed package against the allowed list and the named exceptions, evaluate SPDX expressions and fail closed on WITH, unparsable, SEE LICENSE IN, UNLICENSED or missing fields.

Out of scope: nothing beyond what the lines above state.

### NF-LIC-03: Package rules   (Part 1)

- R1. EVERY dependency SHALL be pinned exactly, be at least 7 days old when chosen, be listed with its purpose, and any install script SHALL be listed with a reason.

Out of scope: nothing beyond what the lines above state.

### NF-PRC-01: One service per commit   (Part 1)

- R1. A check SHALL fail a pull request when one commit changes files of two services.

Out of scope: nothing beyond what the lines above state.

### NF-TST-01: Four test levels   (Part 1)

- R1. EACH service SHALL have unit, component or API, integration and, for the whole product, end-to-end tests in the folders named in SPEC.md.

Out of scope: nothing beyond what the lines above state.

### NF-TST-02: No fixed sleeps   (Part 1)

- R1. TESTS SHALL wait for conditions or use a fake clock and SHALL NOT use fixed sleeps.

Out of scope: nothing beyond what the lines above state.

### NF-CI-01: CI hygiene   (Part 1)

- R1. EVERY GitHub Action SHALL be pinned to a full commit SHA, workflows SHALL request contents read only unless a job needs more, and SHALL use no secrets and no deploy step.

Out of scope: nothing beyond what the lines above state.

### NF-CI-02: CI jobs   (Part 1)

- R1. CI SHALL run build, type-check, unit, API and integration tests against a PostgreSQL service container, plus the audits, on every pull request.

Out of scope: nothing beyond what the lines above state.

### NF-DAT-01: One schema and one role per service   (Part 1)

- R1. THE database SHALL have schemas identity, catalog, community, orders and moderation, each with its own role that has rights only on its own schema.

Out of scope: nothing beyond what the lines above state.

### NF-DAT-02: No cross-schema joins or keys   (Part 1)

- R1. NO migration or query SHALL reference another service's schema, foreign key or table.

Out of scope: nothing beyond what the lines above state.

### NF-LIC-02: Vulnerability audit   (Part 1)

- R1. CI SHALL run npm audit per TypeScript package and pip-audit for Python, fail on high or critical advisories and record moderate ones with a reason.

Out of scope: nothing beyond what the lines above state.

### NF-SEC-09: No secrets in the repository   (Part 1)

- R1. THE repository SHALL hold no secrets, only placeholders in .env.example, and CI SHALL run a secret scan script that fails on a match.

Out of scope: nothing beyond what the lines above state.

### NF-ZT-07: Tokens live only in the environment   (Part 1)

- R1. TOKENS SHALL exist only in environment variables, .env.example SHALL hold placeholders, and tokens SHALL NOT appear in Git, logs, error messages or any NEXT_PUBLIC variable; tests SHALL generate their own.

Out of scope: nothing beyond what the lines above state.

### NF-COD-01: Layering and SOLID   (Part 1)

Rolled out to the service batches listed in .kiro/specs/platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. ROUTES SHALL handle HTTP only, services SHALL hold business rules and repositories SHALL hold SQL, with clients, repositories and clocks injected as interfaces.

Out of scope: nothing beyond what the lines above state.

### NF-COD-03: Fail fast   (Part 1)

Rolled out to the service batches listed in .kiro/specs/platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. EVERY request SHALL be validated before anything is written.

Out of scope: nothing beyond what the lines above state.

### NF-DAT-03: Plain SQL migrations   (Part 1)

Rolled out to the service batches listed in .kiro/specs/platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. EACH service SHALL keep numbered SQL files in its migrations folder, applied in order inside a transaction by a runner that records a checksum and refuses a changed applied file.

Out of scope: nothing beyond what the lines above state.

### NF-OBS-01: Request id   (Part 1)

Rolled out to the service batches listed in .kiro/specs/platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. WHEN a request arrives THE service SHALL use a valid X-Request-Id or create one, return it in the response header and put it in every error body and log line.

Out of scope: nothing beyond what the lines above state.

### NF-OBS-02: Health endpoint   (Part 1)

Rolled out to the service batches listed in .kiro/specs/platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. WHEN anyone asks for health THE service SHALL answer 200 with status ok and nothing else, and 503 when its database is unreachable.

Out of scope: nothing beyond what the lines above state.

### NF-OBS-03: Logs hold no content   (Part 1)

Rolled out to the service batches listed in .kiro/specs/platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. THE service SHALL log only request id, method, route template, status, duration in milliseconds and error code, and SHALL NOT log bodies, text, cookies, tokens or query strings.

Out of scope: nothing beyond what the lines above state.

### NF-SEC-01: Validate every boundary with zod   (Part 1)

Rolled out to the service batches listed in .kiro/specs/platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. THE service SHALL validate every request body, query, parameter and upstream response with a strict schema that rejects unknown fields, returning E_VALIDATION for requests.

Out of scope: nothing beyond what the lines above state.

### NF-SEC-02: Parameterised SQL only   (Part 1)

Rolled out to the service batches listed in .kiro/specs/platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. THE service SHALL build SQL only with placeholders, never by joining strings with user data.

Out of scope: nothing beyond what the lines above state.

### NF-SEC-03: Authorisation in server code   (Part 1)

Rolled out to the service batches listed in .kiro/specs/platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. THE service SHALL check the caller's role and ownership in server code for every endpoint, and the tests SHALL try every endpoint as anonymous, buyer, seller, moderator, the wrong owner and each service token.

Out of scope: nothing beyond what the lines above state.

### NF-SEC-04: Rate limits   (Part 1)

Rolled out to the service batches listed in .kiro/specs/platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. BEFORE parsing a request THE service SHALL limit each remote address to 600 requests in 60 seconds, and for user endpoints SHALL limit each client IP to 120 requests in 60 seconds, returning E_RATE_LIMIT with Retry-After.

Out of scope: nothing beyond what the lines above state.

### NF-SEC-05: Size caps   (Part 1)

Rolled out to the service batches listed in .kiro/specs/platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. THE service SHALL refuse a body over 16384 bytes with E_TOO_LARGE before parsing, and SHALL enforce the field caps in SPEC.md.

Out of scope: nothing beyond what the lines above state.

### NF-ZT-01: Bearer token on every internal call   (Part 1)

Rolled out to the service batches listed in .kiro/specs/platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. THE service SHALL require Authorization Bearer on every internal and service-facing endpoint, compare it in constant time and return E_SERVICE_AUTH when it is missing or wrong.

Out of scope: nothing beyond what the lines above state.

### NF-ZT-02: One token per direction   (Part 1)

Rolled out to the service batches listed in .kiro/specs/platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. EACH caller and callee pair SHALL have its own token from the table in SPEC.md, and a token SHALL be useless on any other link.

Out of scope: nothing beyond what the lines above state.

### NF-ZT-03: Least privilege per token   (Part 1)

Rolled out to the service batches listed in .kiro/specs/platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. EACH token SHALL be limited to the endpoints listed for it in the who-may-call-what table, and any other endpoint SHALL return E_FORBIDDEN.

Out of scope: nothing beyond what the lines above state.

### NF-ZT-04: The server decides the actor   (Part 1)

Rolled out to the service batches listed in .kiro/specs/platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. THE service SHALL take the actor from the verified session or token and SHALL reject any actor field in a body.

Out of scope: nothing beyond what the lines above state.

### NF-ZT-06: Fail closed on missing tokens   (Part 1)

Rolled out to the service batches listed in .kiro/specs/platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. IF a required token or secret is missing or shorter than 32 characters THEN THE service SHALL refuse to start and name the variable without printing a value, and THE system SHALL have no bypass flag.

Out of scope: nothing beyond what the lines above state.

### NF-PRC-02: Reviews   (Part 1)

- R1. A SENIOR review SHALL run for every service pull request from the second service on and for each whole Part, and a junior review SHALL run once at the end, each as described in SPEC.md section 12.

Out of scope: nothing beyond what the lines above state.

### NF-TST-03: Coverage measured per Part   (Part 1)

- R1. COVERAGE SHALL be measured per package at the end of each Part, reported with the targets in SPEC.md, and tests SHALL NOT be added only to raise the number.

Out of scope: nothing beyond what the lines above state.

### NF-FS-01: Unpublished items stay private   (Part 2)

Rolled out to the service batches listed in .kiro/specs/platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. ITEMS that are pending, held or blocked SHALL be returned only to their owner and to moderation, by every endpoint of the owning service.

Out of scope: nothing beyond what the lines above state.

### NF-FS-02: Timeouts   (Part 2)

Rolled out to the service batches listed in .kiro/specs/platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. EVERY call to another service SHALL time out after 2000 ms, and identity calls after 1000 ms, with no retry inside the request.

Out of scope: nothing beyond what the lines above state.

### NF-SEC-11: Prompt-like text is data   (Part 2)

Rolled out to the service batches listed in .kiro/specs/platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. THE system SHALL never put user text into a command, query, template or prompt, and THE web service SHALL render user text only as text.

Out of scope: nothing beyond what the lines above state.

### NF-ZT-05: Validate responses from other services   (Part 2)

Rolled out to the service batches listed in .kiro/specs/platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. EVERY client of another service SHALL validate the response with the contract schema and treat a failure as unavailable, which for scoring means held.

Out of scope: nothing beyond what the lines above state.

### NF-A11Y-05: Automated axe checks   (Part 7)

- R1. EVERY page SHALL pass automated axe checks in GitHub Actions, and no compliance claim SHALL be made.

Out of scope: nothing beyond what the lines above state.

### NF-DOC-04: Proof artifacts   (Part 7)

- R1. THE e2e workflow SHALL take Playwright screenshots of the home page, a product page, an order confirmation and the moderator queue, and upload them and the training artifacts without committing anything.
- R2. EVERY caption in the README SHALL say what the data was, and a fraud figure SHALL be captioned synthetic.

Out of scope: nothing beyond what the lines above state.

### NF-TST-04: End-to-end flows   (Part 7)

- R1. PLAYWRIGHT SHALL run the flows listed in SPEC.md against all services and a real PostgreSQL in GitHub Actions with no mocked APIs.

Out of scope: nothing beyond what the lines above state.
