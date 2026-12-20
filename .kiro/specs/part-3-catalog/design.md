# Part 3: Catalog with browse, search and product pages: design

Format: the four sections required by SPEC.md section 24 and FRAMEWORK.md section 2.1 (1 scope, 2 technical design, 3 functional test specs, 4 technical test specs). Every test row points to a K task, and tests reference an ID from this file. Contracts, error codes and shared numbers are in SPEC.md.

## 1. Scope

Owns categories, listings and the list of 12 built-in pictures in the `catalog` schema.

It does not hold prices of orders, reviews, messages or user accounts. The seller display name is copied into the listing when it is created (no cross-schema join). Sorting by rating is not offered because ratings live in community (recorded in D-26).

In Part 3 there is no trust service. The scorer is an interface with one implementation that returns allow (`PublishAllScorer`) so that every listing is published. K-5.5.2 deletes that implementation and wires the trust and moderation clients. There is no runtime switch between the two.

Out of scope: photo upload, inventory counts, discounts, categories created by users.

## 2. Technical design

### Components and data flow

Port 4002. TypeScript, Express 5.

### 2.1 Endpoints

All `/v1` endpoints are called by web only. User endpoints receive `X-User-Cookie` and resolve it through identity.

| Method | Path | Caller roles | Request schema | Response schema | Errors | F-IDs |
|---|---|---|---|---|---|---|
| GET | /health | anyone | none | HealthResponse | none | NF-OBS-02 |
| GET | /v1/categories | anyone | none | CategoryList | E_SERVICE_AUTH | F-CAT-01 |
| GET | /v1/listings | anyone | ListingQuery (feed=home, or q, category, minPrice, maxPrice, sort of newest, price_asc or price_desc, page) | ListingPage | E_VALIDATION | F-CAT-01, F-CAT-02 |
| GET | /v1/listings/{id} | anyone, owner for unpublished or archived | none | ListingDetail | E_VALIDATION, E_NOT_FOUND, E_UPSTREAM (owner view while identity is down) | F-CAT-03 |
| POST | /v1/listings | seller | CreateListing | ListingDetail | E_VALIDATION, E_FORBIDDEN, E_UNAUTHENTICATED, E_UPSTREAM | F-CAT-04 |
| PATCH | /v1/listings/{id} | owner seller | UpdateListing | ListingDetail | E_VALIDATION, E_FORBIDDEN, E_NOT_FOUND, E_UNAUTHENTICATED, E_UPSTREAM | F-CAT-05 |
| POST | /v1/listings/{id}/archive | owner seller | none | ListingDetail | E_FORBIDDEN, E_NOT_FOUND, E_UNAUTHENTICATED, E_UPSTREAM | F-CAT-05 |
| GET | /v1/sellers/{sellerId}/listings | anyone | page | ListingPage | E_VALIDATION | F-CAT-06 |
| GET | /v1/me/listings | seller | page | OwnListingPage | E_UNAUTHENTICATED, E_FORBIDDEN, E_UPSTREAM | F-CAT-06 |
| GET | /v1/pictures | anyone | none | PictureList | none | F-CAT-08 |
| PATCH | /internal/v1/listings/{id}/status | moderation | StatusChange | ListingStatus | E_FORBIDDEN, E_VALIDATION, E_CONFLICT, E_NOT_FOUND | F-CAT-07 |
| GET | /internal/v1/listings/{id} | community, orders | none | InternalListing | E_FORBIDDEN, E_VALIDATION, E_NOT_FOUND | F-CAT-07 |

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

Schema `catalog`, role `catalog_svc`. Tables `categories` and `listings` (see SPEC.md section 7). Listing columns `status`, `hold_reason`, `archived`, `queued`. `queued` is false while a held or blocked listing still has to be sent to moderation. A timer every 60 seconds picks up listings with `queued = false` and a status of held or blocked, asks trust again if the reason is `trust_unavailable`, and sends the queue item. On restart the same query runs, so nothing depends on memory. In Part 3 the timer is not built: the PublishAllScorer never holds a listing and moderation does not exist, so `queued` stays false. K-5.5.2 adds the timer (DECISIONS.md D-56).

Seed: `src/seed.ts` inserts 4 categories and 12 listings as published. It finds seller ids through identity's lookup endpoint by seed email.

### 2.5 Web pages for this Part

The web pages for this Part are specified in the web sections of `part-1-platform/design.md` section 2.5 (pages, folders, state ownership, errors and trust boundaries); the rows below cover F-WEB-03, F-WEB-04, F-WEB-05, F-WEB-06, F-WEB-07, F-WEB-08, F-WEB-21, NF-ST-05.

## 3. Functional test specs

### 3.1 Requirements covered

| F-ID | Requirement (title) | Scenario file | Part |
|---|---|---|---|
| F-CAT-01 | Categories and home feed | catalog/features/catalog.feature | 3 |
| F-CAT-02 | Search, filter and sort | catalog/features/catalog.feature | 3 |
| F-CAT-03 | Listing detail | catalog/features/catalog.feature | 3 |
| F-CAT-04 | Create a listing | catalog/features/catalog.feature | 3 |
| F-CAT-05 | Edit and archive own listings | catalog/features/catalog.feature | 3 |
| F-CAT-06 | Seller listings | catalog/features/catalog.feature | 3 |
| F-CAT-07 | Internal status and lookup endpoints | catalog/features/catalog.feature | 3 |
| F-CAT-08 | Built-in pictures and seed data | catalog/features/catalog.feature | 3 |
| F-WEB-03 | Home and category pages | web/features/web.feature | 3 |
| F-WEB-04 | Search results | web/features/web.feature | 3 |
| F-WEB-05 | Product page | web/features/web.feature | 3 |
| F-WEB-06 | Seller profile | web/features/web.feature | 3 |
| F-WEB-07 | Sell page | web/features/web.feature | 3 |
| F-WEB-08 | Seller dashboard listings | web/features/web.feature | 3 |
| F-WEB-21 | Built-in SVG pictures | web/features/web.feature | 3 |
| NF-ST-05 | Server components fetch on the server | web/features/web.feature | 3 |

### 3.2 Scenarios

| ID | Scenario | Given | When | Then | Task |
|---|---|---|---|---|---|
| F-CAT-01 | Categories are listed | the seed has run | a visitor asks for categories | 4 categories are returned | K-3.2.2 |
| F-CAT-01 | Home feed has 8 newest published | 12 published listings with different dates | a visitor asks for the home feed | the 8 newest are returned in order | K-3.2.2 |
| F-CAT-01 | Held listings stay out of the feed | one held listing | a visitor asks for the home feed | the held listing is absent | K-3.2.2 |
| F-CAT-02 | Text search matches title | a published listing titled Stoneware Mug | a visitor searches mug | the listing is returned | K-3.2.2 |
| F-CAT-02 | Filters combine | listings in two categories and prices | a visitor sets category and price range | only listings matching both are returned | K-3.2.2 |
| F-CAT-02 | Unknown sort is refused | any state | a visitor sorts by rating | status is 400 E_VALIDATION | K-3.2.2 |
| F-CAT-02 | Wildcard text is literal | a published listing | a visitor searches for a percent sign | no listing matches unless its text contains a percent sign | K-3.2.2 |
| F-CAT-03 | Published detail is public | a published listing | a visitor requests it | status is 200 with all fields | K-3.2.2 |
| F-CAT-03 | Held listing is hidden from others | a held listing | another user requests it | status is 404 E_NOT_FOUND | K-3.2.2 |
| F-CAT-03 | Owner sees own held listing | a held listing | its owner requests it | status is 200 and status is held | K-3.2.2 |
| F-CAT-04 | Seller creates a listing | a signed-in seller | the seller posts a valid listing | status is 201 and the listing has an owner and a status | K-3.2.2 |
| F-CAT-04 | Buyer cannot create | a signed-in buyer | the buyer posts a listing | status is 403 E_FORBIDDEN | K-3.2.2 |
| F-CAT-04 | Unknown picture is refused | a signed-in seller | the seller posts picture key custom-upload | status is 400 E_VALIDATION and no row is written | K-3.2.2 |
| F-CAT-05 | Edit triggers a new score | a published listing | the owner changes the description | the scorer is called and the status is set again | K-3.2.2 |
| F-CAT-05 | Archived listing leaves search | a published listing | the owner archives it | search no longer returns it | K-3.2.2 |
| F-CAT-05 | Other seller cannot edit | a published listing of seller A | seller B edits it | status is 403 E_FORBIDDEN | K-3.2.2 |
| F-CAT-06 | Public seller listing | a seller with 3 published and 1 held listing | a visitor asks for the seller listings | 3 are returned | K-3.2.2 |
| F-CAT-06 | Own listing list shows every status | the same seller | the seller asks for own listings | 4 are returned with statuses | K-3.2.2 |
| F-CAT-07 | Moderation publishes a held listing | a held listing | the moderation token sets published | status is published | K-3.2.2 |
| F-CAT-07 | Repeat request is idempotent | a listing already published by moderation | the same call is repeated | status is 200 and nothing changes | K-3.2.2 |
| F-CAT-07 | Orders token cannot set status | a held listing | the orders token tries to set published | status is 403 E_FORBIDDEN and the listing stays held | K-3.2.2 |
| F-CAT-08 | Pictures are listed | any state | a visitor asks for pictures | 12 keys with alt text are returned | K-3.2.2 |
| F-CAT-08 | Seed is idempotent | an empty schema | the seed runs twice | the table counts are 4 categories and 12 listings after both runs | K-3.2.2 |
| F-CAT-08 | Seed needs its variables | no seed variable is set | the seed runs | it exits with code 1 and no rows exist | K-3.2.2 |
| F-WEB-03 | Home shows cards | the seed has run | a visitor opens the home page | 8 cards and 4 categories are shown | K-3.3.2 |
| F-WEB-03 | Category page | the seed has run | a visitor opens a category | only that category's listings are shown | K-3.3.2 |
| F-WEB-03 | Catalog error state | a failing catalog client | the home page renders | the error state with retry is shown | K-3.3.2 |
| F-WEB-04 | Filters apply | the seed has run | a visitor filters by category and price | the list and the count update | K-3.3.2 |
| F-WEB-04 | Empty results | no matching listing | the page renders | the empty state is shown | K-3.3.2 |
| F-WEB-04 | Filters work by keyboard | the search page is open | the user tabs through controls and submits | the results update and focus returns to the results heading | K-3.3.2 |
| F-WEB-05 | Product page content | a published listing | a visitor opens it | picture, price, seller and description are shown | K-3.3.2 |
| F-WEB-05 | Hidden listing gives not found | a held listing | another user opens it | the not-found page is shown | K-3.3.2 |
| F-WEB-05 | Description is plain text | a description with an HTML tag | the page renders | the tag is shown as text | K-3.3.2 |
| F-WEB-06 | Profile lists items | a seeded seller | a visitor opens the profile | the seller's listings are shown | K-3.3.2 |
| F-WEB-07 | Seller creates a listing | a signed-in seller | the form is completed | the listing appears under the dashboard with a status | K-3.3.2 |
| F-WEB-07 | Buyer sees the offer | a signed-in buyer | the buyer opens the sell page | the Become a seller action is shown | K-3.3.2 |
| F-WEB-07 | Picture picker by keyboard | the picker is rendered | arrow keys and Enter are used | one picture is selected | K-3.3.2 |
| F-WEB-08 | Dashboard lists all statuses | a seller with a published and a held listing | the seller opens the dashboard | both are listed with status text | K-3.3.2 |
| F-WEB-21 | Twelve pictures exist | the pictures folder | the files are counted | there are 12 SVG files each under 4096 bytes | K-3.3.2 |
| F-WEB-21 | Alt text is shown | a card with a picture key | the card renders | the img has the catalog alt text | K-3.3.2 |
| F-WEB-21 | No raster files | the web public folder | its file types are listed | only SVG pictures are present | K-3.3.2 |
| NF-ST-05 | Single fetch | a server-rendered page | the browser bundle is inspected | it contains no query for that data | K-3.3.2 |

## 4. Technical test specs

| ID | Level | Component | Case | Expected | Task |
|---|---|---|---|---|---|
| T-CAT-001 | API | catalog HTTP API | Categories are listed | 4 categories are returned | K-3.2.1 |
| T-CAT-002 | API | catalog HTTP API | Home feed has 8 newest published | the 8 newest are returned in order | K-3.2.1 |
| T-CAT-003 | API | catalog HTTP API | Held listings stay out of the feed | the held listing is absent | K-3.2.1 |
| T-CAT-004 | API | catalog HTTP API | Text search matches title | the listing is returned | K-3.2.1 |
| T-CAT-005 | API | catalog HTTP API | Filters combine | only listings matching both are returned | K-3.2.1 |
| T-CAT-006 | API | catalog HTTP API | Unknown sort is refused | status is 400 E_VALIDATION | K-3.2.1 |
| T-CAT-007 | API | catalog HTTP API | Wildcard text is literal | no listing matches unless its text contains a percent sign | K-3.2.1 |
| T-CAT-008 | API | catalog HTTP API | Published detail is public | status is 200 with all fields | K-3.2.1 |
| T-CAT-009 | API | catalog HTTP API | Held listing is hidden from others | status is 404 E_NOT_FOUND | K-3.2.1 |
| T-CAT-010 | API | catalog HTTP API | Owner sees own held listing | status is 200 and status is held | K-3.2.1 |
| T-CAT-011 | API | catalog HTTP API | Seller creates a listing | status is 201 and the listing has an owner and a status | K-3.2.1 |
| T-CAT-012 | API | catalog HTTP API | Buyer cannot create | status is 403 E_FORBIDDEN | K-3.2.1 |
| T-CAT-013 | API | catalog HTTP API | Unknown picture is refused | status is 400 E_VALIDATION and no row is written | K-3.2.1 |
| T-CAT-014 | API | catalog HTTP API | Edit triggers a new score | the scorer is called and the status is set again | K-3.2.1 |
| T-CAT-015 | API | catalog HTTP API | Archived listing leaves search | search no longer returns it | K-3.2.1 |
| T-CAT-031 | API | catalog HTTP API | Edit of a blocked, held or archived listing is refused | status is 409 E_CONFLICT and nothing changes | K-3.2.1 |
| T-CAT-016 | API | catalog HTTP API | Other seller cannot edit | status is 403 E_FORBIDDEN | K-3.2.1 |
| T-CAT-017 | API | catalog HTTP API | Public seller listing | 3 are returned | K-3.2.1 |
| T-CAT-018 | API | catalog HTTP API | Own listing list shows every status | 4 are returned with statuses | K-3.2.1 |
| T-CAT-019 | API | catalog HTTP API | Moderation publishes a held listing | status is published | K-3.2.1 |
| T-CAT-020 | API | catalog HTTP API | Repeat request is idempotent | status is 200 and nothing changes | K-3.2.1 |
| T-CAT-021 | API | catalog HTTP API | Orders token cannot set status | status is 403 E_FORBIDDEN and the listing stays held | K-3.2.1 |
| T-CAT-022 | API | catalog HTTP API | Pictures are listed | 12 keys with alt text are returned | K-3.2.1 |
| T-CAT-023 | integration | catalog with database or fakes | Seed is idempotent | the table counts are 4 categories and 12 listings after both runs | K-3.2.1 |
| T-CAT-024 | integration | catalog with database or fakes | Seed needs its variables | it exits with code 1 and no rows exist | K-3.2.1 |
| T-WEB-007 | e2e | Playwright, web | Home shows cards | 8 cards and 4 categories are shown | K-3.3.1 |
| T-WEB-008 | e2e | Playwright, web | Category page | only that category's listings are shown | K-3.3.1 |
| T-WEB-009 | component | web component | Catalog error state | the error state with retry is shown | K-3.3.1 |
| T-WEB-010 | e2e | Playwright, web | Filters apply | the list and the count update | K-3.3.1 |
| T-WEB-011 | component | web component | Empty results | the empty state is shown | K-3.3.1 |
| T-WEB-012 | e2e | Playwright, web | Filters work by keyboard | the results update and focus returns to the results heading | K-3.3.1 |
| T-WEB-013 | e2e | Playwright, web | Product page content | picture, price, seller and description are shown | K-3.3.1 |
| T-WEB-014 | e2e | Playwright, web | Hidden listing gives not found | the not-found page is shown | K-3.3.1 |
| T-WEB-015 | component | web component | Description is plain text | the tag is shown as text | K-3.3.1 |
| T-WEB-016 | e2e | Playwright, web | Profile lists items | the seller's listings are shown | K-3.3.1 |
| T-WEB-017 | e2e | Playwright, web | Seller creates a listing | the listing appears under the dashboard with a status | K-3.3.1 |
| T-WEB-018 | e2e | Playwright, web | Buyer sees the offer | the Become a seller action is shown | K-3.3.1 |
| T-WEB-019 | component | web component | Picture picker by keyboard | one picture is selected | K-3.3.1 |
| T-WEB-020 | e2e | Playwright, web | Dashboard lists all statuses | both are listed with status text | K-3.3.1 |
| T-WEB-048 | unit | web module | Twelve pictures exist | there are 12 SVG files each under 4096 bytes | K-3.3.1 |
| T-WEB-049 | component | web component | Alt text is shown | the img has the catalog alt text | K-3.3.1 |
| T-WEB-050 | unit | web module | No raster files | only SVG pictures are present | K-3.3.1 |
| T-ST-005 | component | web component | Single fetch | it contains no query for that data | K-3.3.1 |

### Requirement covered by each test

Each ID above covers exactly one requirement. This table is the coverage map.

| Requirement | IDs |
|---|---|
| F-CAT-01 | T-CAT-001, T-CAT-002, T-CAT-003 |
| F-CAT-02 | T-CAT-004, T-CAT-005, T-CAT-006, T-CAT-007 |
| F-CAT-03 | T-CAT-008, T-CAT-009, T-CAT-010 |
| F-CAT-04 | T-CAT-011, T-CAT-012, T-CAT-013 |
| F-CAT-05 | T-CAT-014, T-CAT-015, T-CAT-016, T-CAT-031 |
| F-CAT-06 | T-CAT-017, T-CAT-018 |
| F-CAT-07 | T-CAT-019, T-CAT-020, T-CAT-021 |
| F-CAT-08 | T-CAT-022, T-CAT-023, T-CAT-024 |
| F-WEB-03 | T-WEB-007, T-WEB-008, T-WEB-009 |
| F-WEB-04 | T-WEB-010, T-WEB-011, T-WEB-012 |
| F-WEB-05 | T-WEB-013, T-WEB-014, T-WEB-015 |
| F-WEB-06 | T-WEB-016 |
| F-WEB-07 | T-WEB-017, T-WEB-018, T-WEB-019 |
| F-WEB-08 | T-WEB-020 |
| F-WEB-21 | T-WEB-048, T-WEB-049, T-WEB-050 |
| NF-ST-05 | T-ST-005 |

### 4.1 Pattern tests run in this service

The following rolled-out rules are tested here with the T-IDs defined in the platform design: NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03. Test titles read `T-xxx-nnn: [catalog] ...`.


Also tested here: NF-SEC-15 (T-SEC-028, T-SEC-029) and NF-SEC-17 (T-SEC-032, T-SEC-033). Test titles read `T-xxx-nnn: [catalog] ...`.
