# Part 7: Moderation with queue page: design

Format: the four sections required by SPEC.md section 24 and FRAMEWORK.md section 2.1 (1 scope, 2 technical design, 3 functional test specs, 4 technical test specs). Every test row points to a K task, and tests reference an ID from this file. Contracts, error codes and shared numbers are in SPEC.md.

## 1. Scope

Owns the moderator queue, moderator decisions with notes, and the audit log, in the `moderation` schema.

It never scores text (trust does), never stores accounts, and never shows items to anyone but moderators.

Out of scope: appeals by users, moderator assignment, statistics.

## 2. Technical design

### Components and data flow

Port 4005. TypeScript, Express 5.

A queue item holds a copy of the text it needs, the check scores and the reason. It holds no foreign key to another service. When a moderator decides, moderation calls the owning service's internal status endpoint and then closes the item and writes the audit entry.

### 2.1 Endpoints

| Method | Path | Callers (token and role) | Request schema | Response schema | Errors | F-IDs |
|---|---|---|---|---|---|---|
| GET | /health | anyone | none | HealthResponse | none | NF-OBS-02 |
| POST | /internal/v1/queue | catalog, community, orders | QueueItemSubmit | QueueItem | E_SERVICE_AUTH, E_FORBIDDEN, E_VALIDATION | F-MOD-01, F-MOD-05 |
| GET | /v1/queue | web with moderator session | QueueQuery (page) | QueuePage | E_VALIDATION, E_UNAUTHENTICATED, E_FORBIDDEN, E_UPSTREAM | F-MOD-02 |
| GET | /v1/queue/{id} | web with moderator session | none | QueueItem | E_VALIDATION, E_UNAUTHENTICATED, E_FORBIDDEN, E_NOT_FOUND, E_UPSTREAM | F-MOD-02 |
| POST | /v1/queue/{id}/decision | web with moderator session | Decision (decision approve or reject, note up to 500 characters) | QueueItem | E_VALIDATION, E_UNAUTHENTICATED, E_FORBIDDEN, E_NOT_FOUND, E_CONFLICT, E_UPSTREAM | F-MOD-03 |
| GET | /v1/audit | web with moderator session | page | AuditPage | E_VALIDATION, E_UNAUTHENTICATED, E_FORBIDDEN, E_UPSTREAM | F-MOD-04 |

### 2.2 Errors

| Code | HTTP | When | Safe message |
|---|---|---|---|
| E_VALIDATION | 400 | Body fails the schema, note too long, actor field present | The request is not valid. |
| E_SERVICE_AUTH | 401 | Bearer token missing or wrong | Service authentication failed. |
| E_UNAUTHENTICATED | 401 | No valid session | Please sign in. |
| E_FORBIDDEN | 403 | Not a moderator, or token claims another source service | You are not allowed to do this. |
| E_NOT_FOUND | 404 | Unknown item | Not found. |
| E_CONFLICT | 409 | Item already closed | This item has already been decided. |
| E_TOO_LARGE | 413 | Body over 16384 bytes | The request is too large. |
| E_RATE_LIMIT | 429 | Address or client IP limit | Too many requests. Try again later. |
| E_UPSTREAM | 503 | The owning service did not confirm | The change could not be applied. The item is still open. |
| E_INTERNAL | 500 | Unexpected error | Something went wrong. |

### 2.3 Trust boundaries

- Receives `web_to_moderation`, `catalog_to_moderation`, `community_to_moderation`, `orders_to_moderation`. Sends `moderation_to_identity`, `moderation_to_catalog`, `moderation_to_community`, `moderation_to_orders`.
- The token on `/internal/v1/queue` decides which source service an item may claim. The actor on a decision is the user resolved from the session, never a body field.
- Responses from owners are validated with the contract schema. A failure counts as "not confirmed" and the item stays open.
- Approve sets the owner status to published, reject sets blocked. No other change is possible through this link.

### 2.4 Data

Schema `moderation`, role `moderation_svc`. Tables `queue_items` and `audit_log`. The role has `INSERT` and `SELECT` on `audit_log` and no `UPDATE` or `DELETE`. Closing an item and writing its audit entry happen in one transaction after the owner confirmed. If the process stops between the owner call and the transaction, the item stays open and a retry gets the owner's idempotent success.

Queue order: open items, priority `normal` before `low`, oldest first.

Shapes (D-83). The owner posts `{ sourceType, sourceId (uuid), text (1 to 2000), status (held, blocked or published), reason, priority, checks (optional, numbers 0 to 1) }` and may add `sourceService`, which must equal the token's service. The source service is always taken from the token. A queue item answers `{ id, sourceService, sourceType, sourceId, ownerStatus, priority, status, text, checks, reason, createdAt, decidedAt, decidedBy, note }`. A decision body is `{ decision: approve or reject, note (optional, up to 500) }`. Closing and the audit entry run in one transaction. No closing audit entry is written when the owner call fails.

### 2.5 Web pages for this Part

The web pages for this Part are specified in the web sections of `part-1-platform/design.md` section 2.5 (pages, folders, state ownership, errors and trust boundaries); the rows below cover F-WEB-10, NF-ST-04, NF-ZT-11.

## 3. Functional test specs

### 3.1 Requirements covered

| F-ID | Requirement (title) | Scenario file | Part |
|---|---|---|---|
| F-MOD-01 | Receive queue items | moderation/features/moderation.feature | 7 |
| F-MOD-02 | Moderator queue | moderation/features/moderation.feature | 7 |
| F-MOD-03 | Decide an item | moderation/features/moderation.feature | 7 |
| F-MOD-04 | Audit log | moderation/features/moderation.feature | 7 |
| F-MOD-05 | Moderation is not a gate for owners | moderation/features/moderation.feature | 7 |
| F-WEB-10 | Moderator queue page | web/features/web.feature | 7 |
| NF-ST-04 | Optimistic edits roll back | web/features/web.feature | 7 |
| NF-ZT-11 | UI checks are convenience only | web/features/web.feature | 7 |

### 3.2 Scenarios

| ID | Scenario | Given | When | Then | Task |
|---|---|---|---|---|---|
| F-MOD-01 | Item is stored | the catalog token | a flagged listing item is posted | status is 201 and the item is open | K-7.2.2 |
| F-MOD-01 | Duplicate is idempotent | an item already stored | the same item is posted again | status is 200 with the same id and one row | K-7.2.2 |
| F-MOD-01 | Token cannot claim another source | the catalog token | an item with source service community is posted | status is 403 E_FORBIDDEN | K-7.2.2 |
| F-MOD-02 | Queue order | one old low item and one new normal item | a moderator lists the queue | the normal item comes first | K-7.2.2 |
| F-MOD-02 | Buyer is refused | a buyer session | the buyer lists the queue | status is 403 E_FORBIDDEN | K-7.2.2 |
| F-MOD-02 | Anonymous is refused | no session | the queue is requested | status is 401 E_UNAUTHENTICATED | K-7.2.2 |
| F-MOD-03 | Approve publishes | an open item and a fake owner | a moderator approves with a note | the owner received published and the item is approved | K-7.2.2 |
| F-MOD-03 | Owner down keeps item open | a fake owner that refuses connections | a moderator rejects | status is 503 E_UPSTREAM and the item is open | K-7.2.2 |
| F-MOD-03 | Closed item is final | an approved item | a moderator rejects it | status is 409 E_CONFLICT | K-7.2.2 |
| F-MOD-03 | Long note is refused | an open item | a note of 501 characters is posted | status is 400 E_VALIDATION | K-7.2.2 |
| F-MOD-04 | Entry is written | a decision | the log is read | one entry names the moderator and the decision | K-7.2.2 |
| F-MOD-04 | Role cannot rewrite | the moderation database role | it runs UPDATE and DELETE on the audit table | both fail with a permission error | K-7.2.2 |
| F-MOD-04 | Actor comes from the session | a body that contains an actor field | a moderator posts a decision | status is 400 E_VALIDATION and the audit actor is the session user | K-7.2.2 |
| F-MOD-05 | Resend after recovery | an owner that held an item while moderation was down | moderation starts and 60 seconds pass | one queue item exists | K-7.2.2 |
| F-MOD-05 | Low priority item keeps owner status | a published review sent with priority low | the item is stored | the owner status stays published | K-7.2.2 |
| F-WEB-10 | Moderator approves | an open item | the moderator approves with a note | the item leaves the open list | K-7.4.2 |
| F-WEB-10 | Rejected change rolls back | a client that rejects the decision | the moderator approves | the row returns and an error is announced | K-7.4.2 |
| F-WEB-10 | Buyer is forbidden | a buyer session | the buyer opens the queue page | the forbidden page is shown | K-7.4.2 |
| NF-ST-04 | Rollback announced | a rejected edit | the response arrives | the old value returns and the status region has the error | K-7.4.2 |
| NF-ZT-11 | Direct call is refused | a buyer session | the decision endpoint is called directly | status is 403 E_FORBIDDEN | K-7.4.2 |

## 4. Technical test specs

| ID | Level | Component | Case | Expected | Task |
|---|---|---|---|---|---|
| T-MOD-001 | API | moderation HTTP API | Item is stored | status is 201 and the item is open | K-7.2.1 |
| T-MOD-002 | API | moderation HTTP API | Duplicate is idempotent | status is 200 with the same id and one row | K-7.2.1 |
| T-MOD-003 | API | moderation HTTP API | Token cannot claim another source | status is 403 E_FORBIDDEN | K-7.2.1 |
| T-MOD-004 | API | moderation HTTP API | Queue order | the normal item comes first | K-7.2.1 |
| T-MOD-005 | API | moderation HTTP API | Buyer is refused | status is 403 E_FORBIDDEN | K-7.2.1 |
| T-MOD-006 | API | moderation HTTP API | Anonymous is refused | status is 401 E_UNAUTHENTICATED | K-7.2.1 |
| T-MOD-007 | integration | moderation with database or fakes | Approve publishes | the owner received published and the item is approved | K-7.2.1 |
| T-MOD-008 | integration | moderation with database or fakes | Owner down keeps item open | status is 503 E_UPSTREAM and the item is open | K-7.2.1 |
| T-MOD-009 | API | moderation HTTP API | Closed item is final | status is 409 E_CONFLICT | K-7.2.1 |
| T-MOD-010 | API | moderation HTTP API | Long note is refused | status is 400 E_VALIDATION | K-7.2.1 |
| T-MOD-011 | integration | moderation with database or fakes | Entry is written | one entry names the moderator and the decision | K-7.2.1 |
| T-MOD-012 | integration | moderation with database or fakes | Role cannot rewrite | both fail with a permission error | K-7.2.1 |
| T-MOD-013 | API | moderation HTTP API | Actor comes from the session | status is 400 E_VALIDATION and the audit actor is the session user | K-7.2.1 |
| T-MOD-014 | integration | moderation with database or fakes | Resend after recovery | one queue item exists | K-7.2.1 |
| T-MOD-015 | integration | moderation with database or fakes | Low priority item keeps owner status | the owner status stays published | K-7.2.1 |
| T-WEB-023 | e2e | Playwright, web | Moderator approves | the item leaves the open list | K-7.4.1 |
| T-WEB-024 | component | web component | Rejected change rolls back | the row returns and an error is announced | K-7.4.1 |
| T-WEB-025 | e2e | Playwright, web | Buyer is forbidden | the forbidden page is shown | K-7.4.1 |
| T-ST-004 | component | web component | Rollback announced | the old value returns and the status region has the error | K-7.4.1 |
| T-ZT-020 | integration | web with database or fakes | Direct call is refused | status is 403 E_FORBIDDEN | K-7.4.1 |

### Requirement covered by each test

Each ID above covers exactly one requirement. This table is the coverage map.

| Requirement | IDs |
|---|---|
| F-MOD-01 | T-MOD-001, T-MOD-002, T-MOD-003 |
| F-MOD-02 | T-MOD-004, T-MOD-005, T-MOD-006 |
| F-MOD-03 | T-MOD-007, T-MOD-008, T-MOD-009, T-MOD-010 |
| F-MOD-04 | T-MOD-011, T-MOD-012, T-MOD-013 |
| F-MOD-05 | T-MOD-014, T-MOD-015 |
| F-WEB-10 | T-WEB-023, T-WEB-024, T-WEB-025 |
| NF-ST-04 | T-ST-004 |
| NF-ZT-11 | T-ZT-020 |

### 4.1 Pattern tests run in this service

The following rolled-out rules are tested here with the T-IDs defined in the platform design: NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03. Test titles read `T-xxx-nnn: [moderation] ...`.


Also tested here: NF-SEC-15 (T-SEC-028, T-SEC-029) and NF-SEC-17 (T-SEC-032, T-SEC-033). Test titles read `T-xxx-nnn: [moderation] ...`.
