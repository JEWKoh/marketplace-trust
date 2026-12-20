# Part 2: Identity with sign-in pages: design

Format: the four sections required by SPEC.md section 24 and FRAMEWORK.md section 2.1 (1 scope, 2 technical design, 3 functional test specs, 4 technical test specs). Every test row points to a K task, and tests reference an ID from this file. Contracts, error codes and shared numbers are in SPEC.md.

## 1. Scope

Owns accounts, sessions and roles (buyer, seller, moderator) in the `identity` schema. Answers "who is this session and which role" for the other services.

It never stores listings, orders, messages or reviews, never sends email, and never offers an endpoint that creates a moderator (moderators exist only through the seed script). Better Auth is used inside this service only. Other services see the contract below, not Better Auth routes.

Out of scope: social sign-in, email verification, password reset, two-factor sign-in (no email is sent and nothing is hosted).

## 2. Technical design

### Components and data flow

Port 4001. TypeScript, Express 5, Better Auth.

### 2.1 Endpoints

| Method | Path | Callers (token) | Request schema | Response schema | Errors | F-IDs |
|---|---|---|---|---|---|---|
| GET | /health | anyone | none | HealthResponse | none | NF-OBS-02 |
| POST | /v1/sign-up | web | SignUpRequest | SignUpResponse | E_VALIDATION, E_CONFLICT, E_RATE_LIMIT, E_ORIGIN | F-IDN-01, F-IDN-06 |
| POST | /v1/sign-in | web | SignInRequest | SignInResponse | E_VALIDATION, E_UNAUTHENTICATED, E_RATE_LIMIT, E_ORIGIN | F-IDN-02, F-IDN-06 |
| POST | /v1/sign-out | web (with session cookie) | none | EmptyResponse | E_UNAUTHENTICATED, E_ORIGIN | F-IDN-02 |
| POST | /v1/me/seller | web (with session cookie) | none | MeResponse | E_UNAUTHENTICATED, E_FORBIDDEN, E_ORIGIN | F-IDN-04 |
| POST | /internal/v1/session/resolve | web, catalog, community, orders, moderation | ResolveRequest | ResolveResponse | E_SERVICE_AUTH, E_UNAUTHENTICATED, E_VALIDATION | F-IDN-03 |
| GET | /internal/v1/users/{id} | web, catalog, community, orders | none | PublicUser | E_SERVICE_AUTH, E_NOT_FOUND | F-IDN-05 |
| GET | /internal/v1/users/lookup?email= | catalog, community, orders (seed scripts) | none | UserId | E_SERVICE_AUTH, E_FORBIDDEN, E_NOT_FOUND | F-IDN-05 |

Sign-up, sign-in and sign-out call `auth.api` inside the service and return the Set-Cookie headers to web, which relays them to the browser. Whether `returnHeaders` exposes the headers in the installed version is Not verified: it is checked first in K-2.2.1 and the fallback is to call the Better Auth handler with a Request object.

### 2.2 Errors

| Code | HTTP | When | Safe message |
|---|---|---|---|
| E_VALIDATION | 400 | Body fails the schema | The request is not valid. |
| E_SERVICE_AUTH | 401 | Bearer token missing or wrong | Service authentication failed. |
| E_UNAUTHENTICATED | 401 | Wrong credentials, or no valid session | Email or password is not correct. |
| E_FORBIDDEN | 403 | Moderator changes role, wrong token for lookup | You are not allowed to do this. |
| E_ORIGIN | 403 | Origin not in the trusted list | The request origin is not allowed. |
| E_NOT_FOUND | 404 | Unknown user id | Not found. |
| E_CONFLICT | 409 | Email already registered | The account could not be created. |
| E_TOO_LARGE | 413 | Body over 16384 bytes | The request is too large. |
| E_RATE_LIMIT | 429 | A limit in SPEC.md section 4 is reached | Too many requests. Try again later. |
| E_INTERNAL | 500 | Unexpected error | Something went wrong. |

### 2.3 Trust boundaries

- Callers: only the tokens in the who-may-call-what table. Identity calls no other service.
- Better Auth is configured with `trustedOrigins` set to the web origin, `useSecureCookies` true, `session.expiresIn` 7 days, `session.updateAge` 1 day and `emailAndPassword.minPasswordLength` 12 and `maxPasswordLength` 128. Passwords are hashed by Better Auth with scrypt (documented). The role field is a Better Auth additional field with `input: false` and default buyer.
- Better Auth's own rate limiter is not relied on (it is off in development by default). Identity runs its own limiters from SPEC.md section 4 in memory.
- Resolve returns role from the database on every call. There is no cache, so a role change or sign-out takes effect at once.

### 2.4 Data

Schema `identity`, role `identity_svc`. Tables `user`, `session`, `account`, `verification` as Better Auth requires, plus the `role` column on `user`. SQL is generated once with the Better Auth CLI in K-2.2.2, reviewed, and committed as `migrations/001_better_auth.sql`; later changes are new numbered files. Session rows are deleted on sign-out. Expired sessions are ignored on resolve and removed by Better Auth when seen.

Seed: `src/seed.ts` creates 7 accounts through Better Auth with the password from `SEED_PASSWORD` and sets role by an `UPDATE` on identity's own table.

### 2.5 Web pages for this Part

The web pages for this Part are specified in the web sections of `part-1-platform/design.md` section 2.5 (pages, folders, state ownership, errors and trust boundaries); the rows below cover F-WEB-02.

## 3. Functional test specs

### 3.1 Requirements covered

| F-ID | Requirement (title) | Scenario file | Part |
|---|---|---|---|
| F-IDN-01 | Sign up | identity/features/identity.feature | 2 |
| F-IDN-02 | Sign in and sign out | identity/features/identity.feature | 2 |
| F-IDN-03 | Resolve a session for other services | identity/features/identity.feature | 2 |
| F-IDN-04 | Become a seller | identity/features/identity.feature | 2 |
| F-IDN-05 | User lookup for other services | identity/features/identity.feature | 2 |
| F-IDN-06 | Rate limits on sign-in and sign-up | identity/features/identity.feature | 2 |
| F-IDN-07 | Seed accounts | identity/features/identity.feature | 2 |
| NF-SEC-07 | Cookie settings | identity/features/identity.feature | 2 |
| NF-SEC-12 | Seed passwords from the environment | identity/features/identity.feature | 2 |
| F-WEB-02 | Sign in and sign up pages | web/features/web.feature | 2 |

### 3.2 Scenarios

| ID | Scenario | Given | When | Then | Task |
|---|---|---|---|---|---|
| F-IDN-01 | Sign up creates a buyer | no account exists for the email | the visitor posts valid sign-up data | status is 201, role is buyer, a session cookie is set | K-2.2.2 |
| F-IDN-01 | Duplicate email is refused | an account exists for the email | the visitor signs up again with that email | status is 409 with E_CONFLICT and the same message as other failures | K-2.2.2 |
| F-IDN-01 | Short password is refused | no account exists | the visitor posts an 11-character password | status is 400 with E_VALIDATION and no row is written | K-2.2.2 |
| F-IDN-02 | Sign in starts a session | a buyer account exists | the user posts the correct credentials | status is 200 and the session cookie is set | K-2.2.2 |
| F-IDN-02 | Wrong password and unknown email look the same | one account exists | a wrong password and an unknown email are tried | both return 401 E_UNAUTHENTICATED with identical bodies apart from the request id | K-2.2.2 |
| F-IDN-02 | Sign out ends the session | a signed-in session | the user signs out and the old cookie is resolved | resolve returns 401 E_UNAUTHENTICATED | K-2.2.2 |
| F-IDN-03 | Valid cookie resolves | a signed-in seller | the catalog token and the cookie are posted | the response holds userId, role seller, displayName and createdAt | K-2.2.2 |
| F-IDN-03 | Expired cookie is refused | a session past its expiry | the cookie is posted | status is 401 E_UNAUTHENTICATED | K-2.2.2 |
| F-IDN-03 | Resolve needs a service token | a valid cookie | the resolve endpoint is called without a token | status is 401 E_SERVICE_AUTH | K-2.2.2 |
| F-IDN-04 | Buyer becomes seller | a signed-in buyer | the user posts to the seller endpoint | role is seller on the next resolve | K-2.2.2 |
| F-IDN-04 | Moderator cannot change role | a signed-in moderator | the user posts to the seller endpoint | status is 403 E_FORBIDDEN and the role stays moderator | K-2.2.2 |
| F-IDN-04 | No endpoint creates a moderator | a signed-in buyer | the user sends role moderator in a sign-up or profile body | status is 400 E_VALIDATION because the field is unknown | K-2.2.2 |
| F-IDN-05 | Public fields only | a seller account | catalog asks for the user by id | the body has id, displayName and role and no email or hash | K-2.2.2 |
| F-IDN-05 | Unknown id | no such user | community asks for a random id | status is 404 E_NOT_FOUND | K-2.2.2 |
| F-IDN-05 | Lookup by email is limited | a seller account | the moderation token asks for lookup by email | status is 403 E_FORBIDDEN | K-2.2.2 |
| F-IDN-06 | Sixth sign-in in a minute is refused | five sign-in attempts from one IP in 60 seconds | a sixth arrives | status is 429 E_RATE_LIMIT with a Retry-After header | K-2.2.2 |
| F-IDN-06 | Per-email limit holds across IPs | ten failed sign-ins for one email from different IPs | an eleventh arrives | status is 429 E_RATE_LIMIT | K-2.2.2 |
| F-IDN-06 | Limit resets after the window | a limiter at its maximum | the fake clock moves 60 seconds forward | the next attempt is allowed | K-2.2.2 |
| F-IDN-07 | Seed creates 7 accounts | an empty identity schema and SEED_PASSWORD set | the seed runs | 2 buyers, 4 sellers and 1 moderator exist | K-2.2.2 |
| F-IDN-07 | Seed twice | the seed has run | it runs again | the account count is still 7 | K-2.2.2 |
| NF-SEC-07 | Cookie attributes | a sign-in | the Set-Cookie header is read | it has HttpOnly, Secure, SameSite=Lax and a 7 day lifetime | K-2.2.2 |
| NF-SEC-12 | Missing variable | SEED_PASSWORD is unset | the identity seed runs | it exits with code 1 and creates nothing | K-2.2.2 |
| NF-SEC-12 | Password is not printed | SEED_PASSWORD is set | the identity seed runs | the output does not contain the value | K-2.2.2 |
| F-WEB-02 | Sign up flow | no account exists | a visitor completes the sign-up form | the header shows the name | K-2.3.2 |
| F-WEB-02 | Field errors are linked | an invalid email | the form is submitted | the message is tied to the field with aria-describedby | K-2.3.2 |
| F-WEB-02 | Wrong password message | an account exists | a wrong password is submitted | the page shows the generic message and no cookie is set | K-2.3.2 |

## 4. Technical test specs

| ID | Level | Component | Case | Expected | Task |
|---|---|---|---|---|---|
| T-IDN-001 | API | identity HTTP API | Sign up creates a buyer | status is 201, role is buyer, a session cookie is set | K-2.2.1 |
| T-IDN-002 | API | identity HTTP API | Duplicate email is refused | status is 409 with E_CONFLICT and the same message as other failures | K-2.2.1 |
| T-IDN-003 | API | identity HTTP API | Short password is refused | status is 400 with E_VALIDATION and no row is written | K-2.2.1 |
| T-IDN-004 | API | identity HTTP API | Sign in starts a session | status is 200 and the session cookie is set | K-2.2.1 |
| T-IDN-005 | API | identity HTTP API | Wrong password and unknown email look the same | both return 401 E_UNAUTHENTICATED with identical bodies apart from the request id | K-2.2.1 |
| T-IDN-006 | API | identity HTTP API | Sign out ends the session | resolve returns 401 E_UNAUTHENTICATED | K-2.2.1 |
| T-IDN-007 | API | identity HTTP API | Valid cookie resolves | the response holds userId, role seller, displayName and createdAt | K-2.2.1 |
| T-IDN-008 | API | identity HTTP API | Expired cookie is refused | status is 401 E_UNAUTHENTICATED | K-2.2.1 |
| T-IDN-009 | API | identity HTTP API | Resolve needs a service token | status is 401 E_SERVICE_AUTH | K-2.2.1 |
| T-IDN-010 | API | identity HTTP API | Buyer becomes seller | role is seller on the next resolve | K-2.2.1 |
| T-IDN-011 | API | identity HTTP API | Moderator cannot change role | status is 403 E_FORBIDDEN and the role stays moderator | K-2.2.1 |
| T-IDN-012 | API | identity HTTP API | No endpoint creates a moderator | status is 400 E_VALIDATION because the field is unknown | K-2.2.1 |
| T-IDN-013 | API | identity HTTP API | Public fields only | the body has id, displayName and role and no email or hash | K-2.2.1 |
| T-IDN-014 | API | identity HTTP API | Unknown id | status is 404 E_NOT_FOUND | K-2.2.1 |
| T-IDN-015 | API | identity HTTP API | Lookup by email is limited | status is 403 E_FORBIDDEN | K-2.2.1 |
| T-IDN-016 | API | identity HTTP API | Sixth sign-in in a minute is refused | status is 429 E_RATE_LIMIT with a Retry-After header | K-2.2.1 |
| T-IDN-017 | API | identity HTTP API | Per-email limit holds across IPs | status is 429 E_RATE_LIMIT | K-2.2.1 |
| T-IDN-018 | unit | identity module | Limit resets after the window | the next attempt is allowed | K-2.2.1 |
| T-IDN-019 | integration | identity with database or fakes | Seed creates 7 accounts | 2 buyers, 4 sellers and 1 moderator exist | K-2.2.1 |
| T-IDN-020 | integration | identity with database or fakes | Seed twice | the account count is still 7 | K-2.2.1 |
| T-SEC-013 | API | identity HTTP API | Cookie attributes | it has HttpOnly, Secure, SameSite=Lax and a 7 day lifetime | K-2.2.1 |
| T-SEC-022 | integration | identity with database or fakes | Missing variable | it exits with code 1 and creates nothing | K-2.2.1 |
| T-SEC-023 | integration | identity with database or fakes | Password is not printed | the output does not contain the value | K-2.2.1 |
| T-WEB-004 | e2e | Playwright, web | Sign up flow | the header shows the name | K-2.3.1 |
| T-WEB-005 | component | web component | Field errors are linked | the message is tied to the field with aria-describedby | K-2.3.1 |
| T-WEB-006 | e2e | Playwright, web | Wrong password message | the page shows the generic message and no cookie is set | K-2.3.1 |

### Requirement covered by each test

Each ID above covers exactly one requirement. This table is the coverage map.

| Requirement | IDs |
|---|---|
| F-IDN-01 | T-IDN-001, T-IDN-002, T-IDN-003 |
| F-IDN-02 | T-IDN-004, T-IDN-005, T-IDN-006 |
| F-IDN-03 | T-IDN-007, T-IDN-008, T-IDN-009 |
| F-IDN-04 | T-IDN-010, T-IDN-011, T-IDN-012 |
| F-IDN-05 | T-IDN-013, T-IDN-014, T-IDN-015 |
| F-IDN-06 | T-IDN-016, T-IDN-017, T-IDN-018 |
| F-IDN-07 | T-IDN-019, T-IDN-020 |
| NF-SEC-07 | T-SEC-013 |
| NF-SEC-12 | T-SEC-022, T-SEC-023 |
| F-WEB-02 | T-WEB-004, T-WEB-005, T-WEB-006 |

### 4.1 Pattern tests run in this service

The following rolled-out rules are tested here with the T-IDs defined in the platform design: NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-ZT-01..NF-ZT-04, NF-ZT-06, NF-DAT-03, NF-COD-01, NF-COD-03. Test titles read `T-xxx-nnn: [identity] ...`.


Also tested here: NF-SEC-15 (T-SEC-028, T-SEC-029) and NF-SEC-17 (T-SEC-032, T-SEC-033). Test titles read `T-xxx-nnn: [identity] ...`.
