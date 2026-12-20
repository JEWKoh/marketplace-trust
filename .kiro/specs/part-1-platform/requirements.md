# Part 1: Platform skeleton: requirements

Requirements follow FRAMEWORK.md section 2.1. Contracts, error codes, constants and the zero trust tables are defined once in SPEC.md and are not repeated here. Status: planning only, nothing is built.

Part 1: Platform skeleton.

Needs: nothing earlier

When a service it calls is down: Nothing is called yet. The web shell talks only to the FakeMarketplaceClient in tests. CI jobs that need PostgreSQL fail when the service container is not ready and are not skipped.

Rules in this file that are rolled out (marked in SPEC.md section 17 with `*`) are written once here and are implemented and tested first in the service Part named by their K task.

### NF-A11Y-01: Colour contrast by script   (Part 1)

- R1. EVERY text and component colour pair in UIUX.md SHALL be checked by a script using the WCAG relative-luminance formula, and the build SHALL fail below the stated ratio.
- R2. NORMAL text SHALL have a contrast ratio of at least 4.5 to 1 and large text at least 3 to 1.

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

Rolled out to the service batches listed in .kiro/specs/part-1-platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. ROUTES SHALL handle HTTP only, services SHALL hold business rules and repositories SHALL hold SQL, with clients, repositories and clocks injected as interfaces.

Out of scope: nothing beyond what the lines above state.

### NF-COD-03: Fail fast   (Part 1)

Rolled out to the service batches listed in .kiro/specs/part-1-platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. EVERY request SHALL be validated before anything is written.

Out of scope: nothing beyond what the lines above state.

### NF-DAT-03: Plain SQL migrations   (Part 1)

Rolled out to the service batches listed in .kiro/specs/part-1-platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. EACH service SHALL keep numbered SQL files in its migrations folder, applied in order inside a transaction by a runner that records a checksum and refuses a changed applied file.

Out of scope: nothing beyond what the lines above state.

### NF-OBS-01: Request id   (Part 1)

Rolled out to the service batches listed in .kiro/specs/part-1-platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. WHEN a request arrives THE service SHALL use a valid X-Request-Id or create one, return it in the response header and put it in every error body and log line.

Out of scope: nothing beyond what the lines above state.

### NF-OBS-02: Health endpoint   (Part 1)

Rolled out to the service batches listed in .kiro/specs/part-1-platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. WHEN anyone asks for health THE service SHALL answer 200 with status ok and nothing else, and 503 when its database is unreachable.

Out of scope: nothing beyond what the lines above state.

### NF-OBS-03: Logs hold no content   (Part 1)

Rolled out to the service batches listed in .kiro/specs/part-1-platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. THE service SHALL log only request id, method, route template, status, duration in milliseconds and error code, and SHALL NOT log bodies, text, cookies, tokens or query strings.

Out of scope: nothing beyond what the lines above state.

### NF-SEC-01: Validate every boundary with zod   (Part 1)

Rolled out to the service batches listed in .kiro/specs/part-1-platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. THE service SHALL validate every request body, query, parameter and upstream response with a strict schema that rejects unknown fields, returning E_VALIDATION for requests.

Out of scope: nothing beyond what the lines above state.

### NF-SEC-02: Parameterised SQL only   (Part 1)

Rolled out to the service batches listed in .kiro/specs/part-1-platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. THE service SHALL build SQL only with placeholders, never by joining strings with user data.

Out of scope: nothing beyond what the lines above state.

### NF-SEC-03: Authorisation in server code   (Part 1)

Rolled out to the service batches listed in .kiro/specs/part-1-platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. THE service SHALL check the caller's role and ownership in server code for every endpoint, and the tests SHALL try every endpoint as anonymous, buyer, seller, moderator, the wrong owner and each service token.

Out of scope: nothing beyond what the lines above state.

### NF-SEC-04: Rate limits   (Part 1)

Rolled out to the service batches listed in .kiro/specs/part-1-platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. BEFORE parsing a request THE service SHALL limit each remote address to 600 requests in 60 seconds, and for user endpoints SHALL limit each client IP to 120 requests in 60 seconds, returning E_RATE_LIMIT with Retry-After.

Out of scope: nothing beyond what the lines above state.

### NF-SEC-05: Size caps   (Part 1)

Rolled out to the service batches listed in .kiro/specs/part-1-platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. THE service SHALL refuse a body over 16384 bytes with E_TOO_LARGE before parsing, and SHALL enforce the field caps in SPEC.md.

Out of scope: nothing beyond what the lines above state.

### NF-ZT-01: Bearer token on every internal call   (Part 1)

Rolled out to the service batches listed in .kiro/specs/part-1-platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. THE service SHALL require Authorization Bearer on every internal and service-facing endpoint, compare it in constant time and return E_SERVICE_AUTH when it is missing or wrong.

Out of scope: nothing beyond what the lines above state.

### NF-ZT-02: One token per direction   (Part 1)

Rolled out to the service batches listed in .kiro/specs/part-1-platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. EACH caller and callee pair SHALL have its own token from the table in SPEC.md, and a token SHALL be useless on any other link.

Out of scope: nothing beyond what the lines above state.

### NF-ZT-03: Least privilege per token   (Part 1)

Rolled out to the service batches listed in .kiro/specs/part-1-platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. EACH token SHALL be limited to the endpoints listed for it in the who-may-call-what table, and any other endpoint SHALL return E_FORBIDDEN.

Out of scope: nothing beyond what the lines above state.

### NF-ZT-04: The server decides the actor   (Part 1)

Rolled out to the service batches listed in .kiro/specs/part-1-platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. THE service SHALL take the actor from the verified session or token and SHALL reject any actor field in a body.

Out of scope: nothing beyond what the lines above state.

### NF-ZT-06: Fail closed on missing tokens   (Part 1)

Rolled out to the service batches listed in .kiro/specs/part-1-platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. IF a required token or secret is missing or shorter than 32 characters THEN THE service SHALL refuse to start and name the variable without printing a value, and THE system SHALL have no bypass flag.

Out of scope: nothing beyond what the lines above state.

### NF-PRC-02: Reviews   (Part 1)

- R1. A SENIOR review SHALL run for every service pull request from the second service on and for each whole Part, and a junior review SHALL run once at the end, each as described in SPEC.md section 12.

Out of scope: nothing beyond what the lines above state.

### NF-TST-03: Coverage measured per Part   (Part 1)

- R1. COVERAGE SHALL be measured per package at the end of each Part, reported with the targets in SPEC.md, and tests SHALL NOT be added only to raise the number.

Out of scope: nothing beyond what the lines above state.

### NF-FS-01: Unpublished items stay private   (Part 1)

Rolled out to the service batches listed in .kiro/specs/part-1-platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. ITEMS that are pending, held or blocked SHALL be returned only to their owner and to moderation, by every endpoint of the owning service.

Out of scope: nothing beyond what the lines above state.

### NF-FS-02: Timeouts   (Part 1)

Rolled out to the service batches listed in .kiro/specs/part-1-platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. EVERY call to another service SHALL time out after 2000 ms, and identity calls after 1000 ms, with no retry inside the request.

Out of scope: nothing beyond what the lines above state.

### NF-SEC-11: Prompt-like text is data   (Part 1)

Rolled out to the service batches listed in .kiro/specs/part-1-platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. THE system SHALL never put user text into a command, query, template or prompt, and THE web service SHALL render user text only as text.

Out of scope: nothing beyond what the lines above state.

### NF-ZT-05: Validate responses from other services   (Part 1)

Rolled out to the service batches listed in .kiro/specs/part-1-platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. EVERY client of another service SHALL validate the response with the contract schema and treat a failure as unavailable, which for scoring means held.

Out of scope: nothing beyond what the lines above state.

### F-WEB-01: Page shell   (Part 1)

- R1. WHEN any page loads THE system SHALL show the banner Demo store: no real payments, sample data, a header with search, cart and account, a footer, breadcrumbs where UIUX.md lists them and a skip link.
- R2. WHEN the viewport is 320 px wide THE system SHALL show the header without horizontal scrolling.

Out of scope: nothing beyond what the lines above state.

### F-WEB-09: State ownership in web   (Part 1)

- R1. THE web service SHALL follow the state ownership table in SPEC.md: server components fetch server data, TanStack Query serves browser-side server state, Zustand holds only the cart and the signed-in role, and useState holds local state.

Out of scope: nothing beyond what the lines above state.

### F-WEB-20: Server-side service calls   (Part 1)

- R1. THE web service SHALL call other services only from server code, forward the session cookie and the client IP, send the right token per service and never expose a token to the browser.
- R2. WHEN a service returns a body that fails its schema THE system SHALL treat it as unavailable.

Out of scope: nothing beyond what the lines above state.

### NF-A11Y-02: Keyboard, focus and target size   (Part 1)

- R1. EVERY control SHALL be reachable by keyboard with a visible focus ring, be at least 44 by 44 px and keep a logical focus order.

Out of scope: nothing beyond what the lines above state.

### NF-A11Y-03: Errors, status and decisions   (Part 1)

- R1. ERRORS SHALL be linked to fields, results SHALL be announced in one polite status region, and decisions SHALL be shown as words so that colour is never the only signal.
- R2. EVERY input SHALL have a visible label, and its error message SHALL be linked to it with aria-describedby.

Out of scope: nothing beyond what the lines above state.

### NF-A11Y-04: Responsive widths   (Part 1)

- R1. EVERY page SHALL be usable at 320, 768 and 1280 px without horizontal scrolling.

Out of scope: nothing beyond what the lines above state.

### NF-SEC-06: Origin check   (Part 1)

- R1. WHEN a browser sends a POST, PUT, PATCH or DELETE to web THE system SHALL require the Origin header to equal the configured web origin and SHALL return E_ORIGIN otherwise.

Out of scope: nothing beyond what the lines above state.

### NF-SEC-08: Security headers   (Part 1)

- R1. THE web service SHALL send a Content-Security-Policy with default-src self and frame-ancestors none, X-Content-Type-Options nosniff and a Referrer-Policy, and THE JSON services SHALL send nosniff and Cache-Control no-store.

Out of scope: nothing beyond what the lines above state.

### NF-ST-01: One owner per piece of state   (Part 1)

- R1. EVERY piece of web state SHALL have one owner as set out in the ownership table in SPEC.md.

Out of scope: nothing beyond what the lines above state.

### NF-ZT-08: Web treats input as untrusted   (Part 1)

- R1. THE web service SHALL validate API responses, local storage and URL parameters with zod at the point of entry and discard what fails.

Out of scope: nothing beyond what the lines above state.

### NF-ZT-09: Components do not fetch   (Part 1)

- R1. UI components SHALL get data only from server components or hooks that use the service client modules, and SHALL NOT call fetch themselves.

Out of scope: nothing beyond what the lines above state.

### NF-ZT-10: Feature folders import through index   (Part 1)

- R1. A web feature SHALL import another feature only through its index.ts.

Out of scope: nothing beyond what the lines above state.

### NF-ARC-01: Services share only contracts   (Part 1)

- R1. EVERY service SHALL import no code from another service or from web, except the contracts/ folder and test helpers, and SHALL keep its own dependency manifest and lockfile so that it builds, starts and is tested alone.

Out of scope: nothing beyond what the lines above state.

### NF-ARC-02: Folder organisation rules   (Part 1)

- R1. THE web code SHALL be organised by feature and each service by layer as drawn in SPEC.md section 15, the shared folder SHALL NOT import from features, and no folder or file SHALL be a dumping ground such as utils, helpers, misc or common.

Out of scope: nothing beyond what the lines above state.

### NF-AUT-01: Autonomy rules in SPEC.md   (Part 1)

- R1. SPEC.md section 14 SHALL contain autonomy rules 1 to 7 and the list of hard stops, and no sentence outside that list SHALL require the owner to approve a step before work continues.

Out of scope: nothing beyond what the lines above state.

### NF-AUT-02: Pull request description   (Part 1)

- R1. THE pull request description of a Part SHALL have at most 10 lines and SHALL contain a Noticed, not changed line and a line for anything skipped.

Out of scope: nothing beyond what the lines above state.

### NF-AUT-03: Only the owner merges   (Part 1)

- R1. NO workflow or script in the repository SHALL merge a pull request, push to main or force push.

Out of scope: nothing beyond what the lines above state.

### NF-SEC-13: Service URLs and tokens come from configuration   (Part 1)

- R1. EVERY service URL and token SHALL be read from configuration at start, SHALL NOT be a literal in code, and SHALL NOT be taken from a request or a database row.

Out of scope: nothing beyond what the lines above state.

### NF-SEC-14: No dynamic code, shell commands or built paths   (Part 1)

- R1. NO service or web code SHALL use eval, new Function, a shell command or a file path built from user input, and web SHALL NOT use dangerouslySetInnerHTML (NF-SEC-11).

Out of scope: nothing beyond what the lines above state.

### NF-SEC-15: No internals in responses   (Part 1)

Rolled out to the service batches listed in .kiro/specs/part-1-platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. AN unexpected error SHALL return 500 E_INTERNAL with a fixed message, and no response or log line SHALL hold a stack trace, a file path, a token or a secret.

Out of scope: nothing beyond what the lines above state.

### NF-SEC-16: Scans each Part and no automatic upgrade   (Part 1)

- R1. AT the end of each Part the npm audit and pip-audit results SHALL be reported, and no workflow or script SHALL upgrade a package to fix a finding.

Out of scope: nothing beyond what the lines above state.

### NF-SEC-17: Services bind to loopback and send no CORS headers   (Part 1)

Rolled out to the service batches listed in .kiro/specs/part-1-platform/design.md section 2.4; each service runs the same tests with its own name in the test title.

- R1. EACH service SHALL listen on 127.0.0.1 only, and SHALL NOT send any Access-Control-Allow-Origin header, so that no origin and never * is allowed.

Out of scope: nothing beyond what the lines above state.

### NF-A11Y-06: Semantic HTML   (Part 1)

- R1. ACTIONS SHALL be buttons and navigation SHALL be links, and no div or span SHALL carry a click handler.

Out of scope: nothing beyond what the lines above state.

### NF-A11Y-07: Component tests query by role or label   (Part 1)

- R1. COMPONENT tests SHALL find elements by role, label or visible text, and SHALL NOT use test ids or CSS selectors.

Out of scope: nothing beyond what the lines above state.

### NF-A11Y-08: No conformance claim   (Part 1)

- R1. NO file in the repository SHALL claim WCAG conformance or compliance, and WCAG 2.2 AA SHALL be written only as a target.

Out of scope: nothing beyond what the lines above state.

### NF-CLI-01: One MarketplaceClient interface with a fake   (Part 1)

- R1. UI components SHALL get data only through hooks and one MarketplaceClient interface, and the interface SHALL have a FakeMarketplaceClient that passes the same contract suite as the real client so that either can replace the other.

Out of scope: nothing beyond what the lines above state.

### NF-DOC-06: Progress file content   (Part 1)

- R1. PROGRESS.md SHALL name the last completed Part, the branch and pull request number, what the next session must do first and the open problems.

Out of scope: nothing beyond what the lines above state.
