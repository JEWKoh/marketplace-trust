# Catalog: design

Format: FRAMEWORK.md section 2.3 and the design-document pattern recorded in DECISIONS.md D-29 (scope, technical design, functional test specs, technical test specs, each row pointing to a task). Contracts, error codes and shared numbers are in SPEC.md.

## 1. Scope

Port 4002. TypeScript, Express 5. Owns categories, listings and the list of 12 built-in pictures in the `catalog` schema.

It does not hold prices of orders, reviews, messages or user accounts. The seller display name is copied into the listing when it is created (no cross-schema join). Sorting by rating is not offered because ratings live in community (recorded in D-26).

In Part 2 there is no trust service. The scorer is an interface with one implementation that returns allow (`PublishAllScorer`) so that every listing is published. K-4.2.2 deletes that implementation and wires the trust and moderation clients. There is no runtime switch between the two.

Out of scope: photo upload, inventory counts, discounts, categories created by users.

## 2. Technical design

### 2.1 Endpoints

All `/v1` endpoints are called by web only. User endpoints receive `X-User-Cookie` and resolve it through identity.

| Method | Path | Caller roles | Request schema | Response schema | Errors | F-IDs |
|---|---|---|---|---|---|---|
| GET | /health | anyone | none | HealthResponse | none | NF-OBS-02 |
| GET | /v1/categories | anyone | none | CategoryList | E_SERVICE_AUTH | F-CAT-01 |
| GET | /v1/listings | anyone | ListingQuery (feed=home, or q, category, minPrice, maxPrice, sort, page) | ListingPage | E_VALIDATION | F-CAT-01, F-CAT-02 |
| GET | /v1/listings/{id} | anyone, owner for unpublished | none | ListingDetail | E_NOT_FOUND | F-CAT-03 |
| POST | /v1/listings | seller | CreateListing | ListingDetail | E_VALIDATION, E_FORBIDDEN, E_UNAUTHENTICATED | F-CAT-04 |
| PATCH | /v1/listings/{id} | owner seller | UpdateListing | ListingDetail | E_VALIDATION, E_FORBIDDEN, E_NOT_FOUND | F-CAT-05 |
| POST | /v1/listings/{id}/archive | owner seller | none | ListingDetail | E_FORBIDDEN, E_NOT_FOUND | F-CAT-05 |
| GET | /v1/sellers/{sellerId}/listings | anyone | page | ListingPage | E_VALIDATION | F-CAT-06 |
| GET | /v1/me/listings | seller | page | OwnListingPage | E_UNAUTHENTICATED, E_FORBIDDEN | F-CAT-06 |
| GET | /v1/pictures | anyone | none | PictureList | none | F-CAT-08 |
| PATCH | /internal/v1/listings/{id}/status | moderation | StatusChange | ListingStatus | E_FORBIDDEN, E_CONFLICT, E_NOT_FOUND | F-CAT-07 |
| GET | /internal/v1/listings/{id} | community, orders | none | InternalListing | E_FORBIDDEN, E_NOT_FOUND | F-CAT-07 |

### 2.2 Errors

| Code | HTTP | When | Safe message |
|---|---|---|---|
| E_VALIDATION | 400 | Body, query or parameter fails the schema | The request is not valid. |
| E_SERVICE_AUTH | 401 | Bearer token missing or wrong | Service authentication failed. |
| E_UNAUTHENTICATED | 401 | No valid session on a user endpoint | Please sign in. |
| E_FORBIDDEN | 403 | Wrong role, wrong owner or token not allowed | You are not allowed to do this. |
| E_NOT_FOUND | 404 | Missing or not visible to the caller | Not found. |
| E_CONFLICT | 409 | Status transition not allowed | The item is not in a state that allows this. |
| E_TOO_LARGE | 413 | Body over 16384 bytes | The request is too large. |
| E_RATE_LIMIT | 429 | Address or client IP limit | Too many requests. Try again later. |
| E_UPSTREAM | 503 | Identity unreachable or invalid | A required service is not available. |
| E_INTERNAL | 500 | Unexpected error | Something went wrong. |

A listing that trust or moderation cannot handle is not an error for the seller: the response is 201 with status held.

### 2.3 Trust boundaries

- Receives tokens `web_to_catalog`, `community_to_catalog`, `orders_to_catalog`, `moderation_to_catalog`. Sends `catalog_to_identity`, `catalog_to_trust`, `catalog_to_moderation`.
- Validates on receipt: every body, query and parameter with zod. Validates every response from identity, trust and moderation with the contract schemas. A failure counts as unavailable (held).
- Moderation may only set status to published or blocked on an existing listing. It cannot change text, price or owner.
- The seller is the session user. A `sellerId` in a create body is rejected as an unknown field.

### 2.4 Data

Schema `catalog`, role `catalog_svc`. Tables `categories` and `listings` (see SPEC.md section 7). Listing columns `status`, `hold_reason`, `archived`, `queued`. `queued` is false while a held or blocked listing still has to be sent to moderation. A timer every 60 seconds picks up listings with `queued = false` and a status of held or blocked, asks trust again if the reason is `trust_unavailable`, and sends the queue item. On restart the same query runs, so nothing depends on memory.

Seed: `src/seed.ts` inserts 4 categories and 12 listings as published. It finds seller ids through identity's lookup endpoint by seed email.

## 3. Functional test specs

### 3.1 F table

| F-ID | Requirement (title) | Scenario file | Part |
|---|---|---|---|
| F-CAT-01 | Categories and home feed | catalog/features/catalog.feature | 2 |
| F-CAT-02 | Search, filter and sort | catalog/features/catalog.feature | 2 |
| F-CAT-03 | Listing detail | catalog/features/catalog.feature | 2 |
| F-CAT-04 | Create a listing | catalog/features/catalog.feature | 2 |
| F-CAT-05 | Edit and archive own listings | catalog/features/catalog.feature | 2 |
| F-CAT-06 | Seller listings | catalog/features/catalog.feature | 2 |
| F-CAT-07 | Internal status and lookup endpoints | catalog/features/catalog.feature | 2 |
| F-CAT-08 | Built-in pictures and seed data | catalog/features/catalog.feature | 2 |
| F-CAT-09 | Catalog decision handling and fail-safe | catalog/features/catalog.feature | 4 |

### 3.2 Scenarios

| ID | Scenario | Given | When | Then | Task |
|---|---|---|---|---|---|
| F-CAT-01 | Categories are listed | the seed has run | a visitor asks for categories | 4 categories are returned | K-2.1.2 |
| F-CAT-01 | Home feed has 8 newest published | 12 published listings with different dates | a visitor asks for the home feed | the 8 newest are returned in order | K-2.1.2 |
| F-CAT-01 | Held listings stay out of the feed | one held listing | a visitor asks for the home feed | the held listing is absent | K-2.1.2 |
| F-CAT-02 | Text search matches title | a published listing titled Stoneware Mug | a visitor searches mug | the listing is returned | K-2.1.2 |
| F-CAT-02 | Filters combine | listings in two categories and prices | a visitor sets category and price range | only listings matching both are returned | K-2.1.2 |
| F-CAT-02 | Unknown sort is refused | any state | a visitor sorts by rating | status is 400 E_VALIDATION | K-2.1.2 |
| F-CAT-02 | Wildcard text is literal | a published listing | a visitor searches for a percent sign | no listing matches unless its text contains a percent sign | K-2.1.2 |
| F-CAT-03 | Published detail is public | a published listing | a visitor requests it | status is 200 with all fields | K-2.1.2 |
| F-CAT-03 | Held listing is hidden from others | a held listing | another user requests it | status is 404 E_NOT_FOUND | K-2.1.2 |
| F-CAT-03 | Owner sees own held listing | a held listing | its owner requests it | status is 200 and status is held | K-2.1.2 |
| F-CAT-04 | Seller creates a listing | a signed-in seller | the seller posts a valid listing | status is 201 and the listing has an owner and a status | K-2.1.2 |
| F-CAT-04 | Buyer cannot create | a signed-in buyer | the buyer posts a listing | status is 403 E_FORBIDDEN | K-2.1.2 |
| F-CAT-04 | Unknown picture is refused | a signed-in seller | the seller posts picture key custom-upload | status is 400 E_VALIDATION and no row is written | K-2.1.2 |
| F-CAT-05 | Edit triggers a new score | a published listing | the owner changes the description | the scorer is called and the status is set again | K-2.1.2 |
| F-CAT-05 | Archived listing leaves search | a published listing | the owner archives it | search no longer returns it | K-2.1.2 |
| F-CAT-05 | Other seller cannot edit | a published listing of seller A | seller B edits it | status is 403 E_FORBIDDEN | K-2.1.2 |
| F-CAT-06 | Public seller listing | a seller with 3 published and 1 held listing | a visitor asks for the seller listings | 3 are returned | K-2.1.2 |
| F-CAT-06 | Own listing list shows every status | the same seller | the seller asks for own listings | 4 are returned with statuses | K-2.1.2 |
| F-CAT-07 | Moderation publishes a held listing | a held listing | the moderation token sets published | status is published | K-2.1.2 |
| F-CAT-07 | Repeat request is idempotent | a listing already published by moderation | the same call is repeated | status is 200 and nothing changes | K-2.1.2 |
| F-CAT-07 | Orders token cannot set status | a held listing | the orders token tries to set published | status is 403 E_FORBIDDEN and the listing stays held | K-2.1.2 |
| F-CAT-08 | Pictures are listed | any state | a visitor asks for pictures | 12 keys with alt text are returned | K-2.1.2 |
| F-CAT-08 | Seed is idempotent | an empty schema | the seed runs twice | the table counts are 4 categories and 12 listings after both runs | K-2.1.2 |
| F-CAT-08 | Seed needs its variables | no seed variable is set | the seed runs | it exits with code 1 and no rows exist | K-2.1.2 |
| F-CAT-09 | Allow publishes | a fake trust that allows | a seller creates a listing | status is published | K-4.2.2 |
| F-CAT-09 | Flag holds and queues | a fake trust that flags | a seller creates a listing | status is held and one queue item was sent | K-4.2.2 |
| F-CAT-09 | Trust down holds | a trust that refuses connections | a seller creates a listing | status is held and the listing is not in search | K-4.2.2 |
| F-CAT-09 | Slow trust holds | a trust that answers after 2500 ms | a seller creates a listing | status is held after 2000 ms | K-4.2.2 |
| F-CAT-09 | Invalid trust response holds | a trust that returns a body failing the schema | a seller creates a listing | status is held | K-4.2.2 |
| F-CAT-09 | Moderation down keeps held and retries | trust flags and moderation is down | 60 seconds pass on a fake clock | the item is sent again and the listing stays held | K-4.2.2 |

## 4. Technical test specs

| T-ID | F-ID | Level | Component | Case | Expected | Task |
|---|---|---|---|---|---|---|
| T-CAT-001 | F-CAT-01 | API | catalog HTTP API | Categories are listed | 4 categories are returned | K-2.1.1 |
| T-CAT-002 | F-CAT-01 | API | catalog HTTP API | Home feed has 8 newest published | the 8 newest are returned in order | K-2.1.1 |
| T-CAT-003 | F-CAT-01 | API | catalog HTTP API | Held listings stay out of the feed | the held listing is absent | K-2.1.1 |
| T-CAT-004 | F-CAT-02 | API | catalog HTTP API | Text search matches title | the listing is returned | K-2.1.1 |
| T-CAT-005 | F-CAT-02 | API | catalog HTTP API | Filters combine | only listings matching both are returned | K-2.1.1 |
| T-CAT-006 | F-CAT-02 | API | catalog HTTP API | Unknown sort is refused | status is 400 E_VALIDATION | K-2.1.1 |
| T-CAT-007 | F-CAT-02 | API | catalog HTTP API | Wildcard text is literal | no listing matches unless its text contains a percent sign | K-2.1.1 |
| T-CAT-008 | F-CAT-03 | API | catalog HTTP API | Published detail is public | status is 200 with all fields | K-2.1.1 |
| T-CAT-009 | F-CAT-03 | API | catalog HTTP API | Held listing is hidden from others | status is 404 E_NOT_FOUND | K-2.1.1 |
| T-CAT-010 | F-CAT-03 | API | catalog HTTP API | Owner sees own held listing | status is 200 and status is held | K-2.1.1 |
| T-CAT-011 | F-CAT-04 | API | catalog HTTP API | Seller creates a listing | status is 201 and the listing has an owner and a status | K-2.1.1 |
| T-CAT-012 | F-CAT-04 | API | catalog HTTP API | Buyer cannot create | status is 403 E_FORBIDDEN | K-2.1.1 |
| T-CAT-013 | F-CAT-04 | API | catalog HTTP API | Unknown picture is refused | status is 400 E_VALIDATION and no row is written | K-2.1.1 |
| T-CAT-014 | F-CAT-05 | API | catalog HTTP API | Edit triggers a new score | the scorer is called and the status is set again | K-2.1.1 |
| T-CAT-015 | F-CAT-05 | API | catalog HTTP API | Archived listing leaves search | search no longer returns it | K-2.1.1 |
| T-CAT-016 | F-CAT-05 | API | catalog HTTP API | Other seller cannot edit | status is 403 E_FORBIDDEN | K-2.1.1 |
| T-CAT-017 | F-CAT-06 | API | catalog HTTP API | Public seller listing | 3 are returned | K-2.1.1 |
| T-CAT-018 | F-CAT-06 | API | catalog HTTP API | Own listing list shows every status | 4 are returned with statuses | K-2.1.1 |
| T-CAT-019 | F-CAT-07 | API | catalog HTTP API | Moderation publishes a held listing | status is published | K-2.1.1 |
| T-CAT-020 | F-CAT-07 | API | catalog HTTP API | Repeat request is idempotent | status is 200 and nothing changes | K-2.1.1 |
| T-CAT-021 | F-CAT-07 | API | catalog HTTP API | Orders token cannot set status | status is 403 E_FORBIDDEN and the listing stays held | K-2.1.1 |
| T-CAT-022 | F-CAT-08 | API | catalog HTTP API | Pictures are listed | 12 keys with alt text are returned | K-2.1.1 |
| T-CAT-023 | F-CAT-08 | integration | catalog with database or fakes | Seed is idempotent | the table counts are 4 categories and 12 listings after both runs | K-2.1.1 |
| T-CAT-024 | F-CAT-08 | integration | catalog with database or fakes | Seed needs its variables | it exits with code 1 and no rows exist | K-2.1.1 |
| T-CAT-025 | F-CAT-09 | integration | catalog with database or fakes | Allow publishes | status is published | K-4.2.1 |
| T-CAT-026 | F-CAT-09 | integration | catalog with database or fakes | Flag holds and queues | status is held and one queue item was sent | K-4.2.1 |
| T-CAT-027 | F-CAT-09 | integration | catalog with database or fakes | Trust down holds | status is held and the listing is not in search | K-4.2.1 |
| T-CAT-028 | F-CAT-09 | integration | catalog with database or fakes | Slow trust holds | status is held after 2000 ms | K-4.2.1 |
| T-CAT-029 | F-CAT-09 | integration | catalog with database or fakes | Invalid trust response holds | status is held | K-4.2.1 |
| T-CAT-030 | F-CAT-09 | integration | catalog with database or fakes | Moderation down keeps held and retries | the item is sent again and the listing stays held | K-4.2.1 |

### 4.1 Pattern tests run in this service

The following rolled-out rules are tested here with the T-IDs defined in the platform design: NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03. Test titles read `T-xxx-nnn: [catalog] ...`.
