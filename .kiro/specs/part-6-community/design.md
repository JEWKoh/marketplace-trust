# Part 6: Community with messages, reviews and sentiment: design

Format: the four sections required by SPEC.md section 24 and FRAMEWORK.md section 2.1 (1 scope, 2 technical design, 3 functional test specs, 4 technical test specs). Every test row points to a K task, and tests reference an ID from this file. Contracts, error codes and shared numbers are in SPEC.md.

## 1. Scope

Owns buyer-to-seller messages about a listing and product reviews with star ratings and their sentiment, in the `community` schema.

It does not own listings (it asks catalog), orders (it asks orders whether a buyer may review) or accounts (it asks identity). It does not run any model: it asks trust for scores.

Out of scope: attachments, read receipts, editing a message or review after sending, seller replies to reviews, notifications.

## 2. Technical design

### Components and data flow

Port 4003. TypeScript, Express 5.

A thread is the pair (listing id, buyer id), computed from the messages. There is no thread table (D-36).

### 2.1 Endpoints

| Method | Path | Caller roles | Request schema | Response schema | Errors | F-IDs |
|---|---|---|---|---|---|---|
| GET | /health | anyone | none | HealthResponse | none | NF-OBS-02 |
| POST | /v1/messages | signed-in user | SendMessage (listingId, buyerId optional for the seller's reply, body 1 to 1000) | Message | E_VALIDATION, E_FORBIDDEN, E_NOT_FOUND, E_RATE_LIMIT | F-COM-01, F-COM-03 |
| GET | /v1/inbox | signed-in user | page | ThreadPage | E_UNAUTHENTICATED | F-COM-02 |
| GET | /v1/threads/{listingId}/{buyerId}/messages | participant | page | MessagePage | E_NOT_FOUND | F-COM-02 |
| POST | /v1/reviews | buyer with a confirmed order | CreateReview (listingId, stars 1 to 5, body 1 to 1000) | Review | E_VALIDATION, E_FORBIDDEN, E_CONFLICT, E_UPSTREAM | F-COM-04, F-COM-08, F-COM-09 |
| GET | /v1/listings/{id}/review-eligibility | signed-in user | none | Eligibility | E_UNAUTHENTICATED, E_UPSTREAM | F-COM-04 |
| GET | /v1/listings/{id}/reviews | anyone | page | ReviewPage | E_VALIDATION | F-COM-05 |
| GET | /v1/listings/{id}/review-summary | anyone | none | ReviewSummary | none | F-COM-06 |
| GET | /v1/sellers/{id}/review-summary | anyone | none | ReviewSummary | none | F-COM-07 |
| GET | /v1/sellers/{id}/sentiment-trend | that seller | none | SentimentTrend | E_FORBIDDEN | F-COM-07 |
| PATCH | /internal/v1/messages/{id}/status | moderation | StatusChange | StatusResult | E_FORBIDDEN, E_CONFLICT, E_NOT_FOUND | F-COM-10 |
| PATCH | /internal/v1/reviews/{id}/status | moderation | StatusChange | StatusResult | E_FORBIDDEN, E_CONFLICT, E_NOT_FOUND | F-COM-10 |

### 2.2 Errors

| Code | HTTP | When | Safe message |
|---|---|---|---|
| E_VALIDATION | 400 | Body, query or parameter fails the schema | The request is not valid. |
| E_SERVICE_AUTH | 401 | Bearer token missing or wrong | Service authentication failed. |
| E_UNAUTHENTICATED | 401 | No valid session | Please sign in. |
| E_FORBIDDEN | 403 | Wrong role, no eligible order, seller starting a thread | You are not allowed to do this. |
| E_NOT_FOUND | 404 | Listing or thread not visible | Not found. |
| E_CONFLICT | 409 | Second review of one listing, status transition not allowed | This cannot be done again. |
| E_TOO_LARGE | 413 | Body over 16384 bytes | The request is too large. |
| E_RATE_LIMIT | 429 | Message limit, address or client IP limit | Too many requests. Try again later. |
| E_UPSTREAM | 503 | Identity, catalog or orders unreachable or invalid when the answer is needed before saving | A required service is not available. |
| E_INTERNAL | 500 | Unexpected error | Something went wrong. |

Trust or moderation being unavailable is not an error for the sender: the response is 201 with status held.

### 2.3 Trust boundaries

- Receives `web_to_community`, `moderation_to_community`. Sends `community_to_identity`, `community_to_catalog`, `community_to_orders`, `community_to_trust`, `community_to_moderation`.
- Validates every response from identity, catalog, orders, trust and moderation. A failed scoring call keeps the item held. A failed catalog or orders call before saving refuses with E_UPSTREAM and saves nothing.
- Sentiment fields are stored with the review. A sentiment label never changes the review status by itself.
- Seller and display names are copied when saved (`seller_id` from catalog, author name from identity).

### 2.4 Data

Schema `community`, role `community_svc`. Tables `messages` and `product_reviews` with a unique key on (`listing_id`, `buyer_id`) for reviews. `queued` and `hold_reason` work as in catalog, with the same 60 second timer. Weekly trend is computed on read from `created_at` of published reviews (weeks start Monday, UTC), never stored.

Seed: `src/seed.ts` creates 8 reviews through the normal scoring path. It needs trust, orders, catalog and identity running.

### 2.5 Web pages for this Part

The web pages for this Part are specified in the web sections of `part-1-platform/design.md` section 2.5 (pages, folders, state ownership, errors and trust boundaries); the rows below cover F-WEB-12, F-WEB-17, F-WEB-18, F-WEB-19.

## 3. Functional test specs

### 3.1 Requirements covered

| F-ID | Requirement (title) | Scenario file | Part |
|---|---|---|---|
| F-COM-01 | Send a message about a listing | community/features/community.feature | 6 |
| F-COM-02 | Inbox and threads | community/features/community.feature | 6 |
| F-COM-03 | Message decision handling and fail-safe | community/features/community.feature | 6 |
| F-COM-10 | Internal status endpoints | community/features/community.feature | 6 |
| F-COM-04 | Write a product review | community/features/community.feature | 6 |
| F-COM-05 | Product reviews list | community/features/community.feature | 6 |
| F-COM-06 | Product sentiment summary | community/features/community.feature | 6 |
| F-COM-07 | Seller sentiment summary and trend | community/features/community.feature | 6 |
| F-COM-08 | Disagreement signal | community/features/community.feature | 6 |
| F-COM-09 | Review decision handling and fail-safe | community/features/community.feature | 6 |
| F-COM-11 | Seeded reviews | community/features/community.feature | 6 |
| F-WEB-12 | Inbox and message seller | web/features/web.feature | 6 |
| F-WEB-17 | Reviews and sentiment on pages | web/features/web.feature | 6 |
| F-WEB-18 | Write a review | web/features/web.feature | 6 |
| F-WEB-19 | Seller sentiment trend | web/features/web.feature | 6 |

### 3.2 Scenarios

| ID | Scenario | Given | When | Then | Task |
|---|---|---|---|---|---|
| F-COM-01 | Buyer sends a message | a published listing and a signed-in buyer | the buyer sends a message | status is 201 and the message has a status | K-6.2.2 |
| F-COM-01 | Seller cannot start a thread | a signed-in seller | the seller posts a first message on own listing | status is 403 E_FORBIDDEN | K-6.2.2 |
| F-COM-01 | Eleventh message is limited | ten messages from one user in 60 seconds | an eleventh is sent | status is 429 E_RATE_LIMIT | K-6.2.2 |
| F-COM-01 | Unknown listing | no such listing | a message is sent | status is 404 E_NOT_FOUND | K-6.2.2 |
| F-COM-01 | Over-long message | any state | 1001 characters are posted | status is 400 E_VALIDATION | K-6.2.2 |
| F-COM-02 | Recipient sees published only | one published and one held message from a buyer | the seller reads the thread | only the published one is returned | K-6.2.2 |
| F-COM-02 | Sender sees own held message | a held message | its sender reads the thread | the message is shown with status held | K-6.2.2 |
| F-COM-02 | Stranger gets not found | a thread between two users | a third user reads it | status is 404 E_NOT_FOUND | K-6.2.2 |
| F-COM-03 | Allow publishes a message | a fake trust that allows | a message is sent | status is published | K-6.2.2 |
| F-COM-03 | Flag holds a message | a fake trust that flags | a message is sent | status is held and one queue item was sent | K-6.2.2 |
| F-COM-03 | Trust down holds a message | a trust that refuses connections | a message is sent | status is held and the recipient sees nothing | K-6.2.2 |
| F-COM-03 | Slow trust holds a message | a trust that answers after 2500 ms | a message is sent | status is held after 2000 ms | K-6.2.2 |
| F-COM-03 | Moderation down retries | a flagged message and a moderation that is down | 60 seconds pass on a fake clock | the item is resent and the message stays held | K-6.2.2 |
| F-COM-10 | Moderation sets a message | a held message | the moderation token sets published | the recipient sees it | K-6.2.2 |
| F-COM-10 | Other token refused | a held review | the catalog token tries to set published | status is 403 E_FORBIDDEN | K-6.2.2 |
| F-COM-04 | Eligible buyer reviews | a buyer with a confirmed order | the buyer posts 4 stars and text | status is 201 with a status | K-6.4.2 |
| F-COM-04 | No order no review | a buyer without an order | the buyer posts a review | status is 403 E_FORBIDDEN | K-6.4.2 |
| F-COM-04 | One review per listing | a buyer who already reviewed | the buyer posts again | status is 409 E_CONFLICT | K-6.4.2 |
| F-COM-04 | Orders unavailable refuses | an orders service that is down | a review is posted | status is 503 E_UPSTREAM and nothing is saved | K-6.4.2 |
| F-COM-05 | Only published reviews | one published and one held review | a visitor lists reviews | only the published one is returned | K-6.4.2 |
| F-COM-05 | Negative label stays visible | a published review labelled negative | a visitor lists reviews | the review is returned with label negative | K-6.4.2 |
| F-COM-06 | Summary numbers | 6 published reviews with 5 positive and 1 negative | a visitor asks for the summary | count is 6 and positive share is 5 of 6 | K-6.4.2 |
| F-COM-06 | Few reviews note | 3 published reviews | a visitor asks for the summary | fewReviews is true | K-6.4.2 |
| F-COM-06 | Empty summary | no reviews | a visitor asks for the summary | counts are 0 and the share is absent | K-6.4.2 |
| F-COM-07 | Seller summary | reviews on two listings of one seller | a visitor asks for the seller summary | the counts cover both listings | K-6.4.2 |
| F-COM-07 | Trend has 8 weeks | reviews in 3 of the last 8 weeks | the seller asks for the trend | 8 entries are returned and empty weeks have count 0 | K-6.4.2 |
| F-COM-07 | Trend is private | a signed-in buyer | the buyer asks for a seller's trend | status is 403 E_FORBIDDEN | K-6.4.2 |
| F-COM-08 | Disagreement queues at low priority | a fake trust that returns allow with disagreement | a review is posted | the review is published and a low-priority item was sent | K-6.4.2 |
| F-COM-08 | Rejection blocks the review | a published review with a low-priority item | moderation sets blocked | the review disappears from the list | K-6.4.2 |
| F-COM-09 | Flag holds a review | a fake trust that flags | a review is posted | status is held and one queue item was sent | K-6.4.2 |
| F-COM-09 | Trust down holds a review | a trust that refuses connections | a review is posted | status is held and the list does not show it | K-6.4.2 |
| F-COM-09 | Slow trust holds a review | a trust that answers after 2500 ms | a review is posted | status is held after 2000 ms | K-6.4.2 |
| F-COM-09 | Invalid trust body holds a review | a trust body that fails the schema | a review is posted | status is held | K-6.4.2 |
| F-COM-11 | Seed creates 8 reviews | seeded sellers, buyers, listings and orders | the seed runs | 8 reviews exist and one has a low-priority queue item | K-6.4.2 |
| F-COM-11 | Seed twice | the seed has run | it runs again | the count is still 8 | K-6.4.2 |
| F-WEB-12 | Buyer messages a seller | a signed-in buyer on a product page | the buyer sends a message | the thread appears with a status | K-6.3.2 |
| F-WEB-12 | Seller reads the inbox | a published message | the seller opens the inbox | the thread and message are shown as text | K-6.3.2 |
| F-WEB-12 | Injection-like text is plain | a message with prompt-like text | the thread renders | the text is shown unchanged and nothing is executed | K-6.3.2 |
| F-WEB-17 | Summary with count | a product with 6 published reviews | a visitor opens it | the page shows the share and the text of 6 reviews | K-6.5.2 |
| F-WEB-17 | Few reviews note | a summary with 3 reviews | the summary renders | the few-reviews note is shown | K-6.5.2 |
| F-WEB-17 | Model note is present | a summary renders | its text is read | the note about the model and no neutral class is present | K-6.5.2 |
| F-WEB-18 | Eligible buyer sees the form | a buyer with a confirmed order | the buyer opens the product | the review form is shown | K-6.5.2 |
| F-WEB-18 | Others see no form | a buyer without an order | the buyer opens the product | a short reason is shown instead of the form | K-6.5.2 |
| F-WEB-18 | Stars by keyboard | the star control | arrow keys are pressed | the rating changes and is announced | K-6.5.2 |
| F-WEB-19 | Trend table | a seller with reviews | the seller opens the dashboard | a table of 8 weeks is shown | K-6.5.2 |

## 4. Technical test specs

| ID | Level | Component | Case | Expected | Task |
|---|---|---|---|---|---|
| T-COM-001 | API | community HTTP API | Buyer sends a message | status is 201 and the message has a status | K-6.2.1 |
| T-COM-002 | API | community HTTP API | Seller cannot start a thread | status is 403 E_FORBIDDEN | K-6.2.1 |
| T-COM-003 | API | community HTTP API | Eleventh message is limited | status is 429 E_RATE_LIMIT | K-6.2.1 |
| T-COM-004 | API | community HTTP API | Unknown listing | status is 404 E_NOT_FOUND | K-6.2.1 |
| T-COM-005 | API | community HTTP API | Over-long message | status is 400 E_VALIDATION | K-6.2.1 |
| T-COM-006 | API | community HTTP API | Recipient sees published only | only the published one is returned | K-6.2.1 |
| T-COM-007 | API | community HTTP API | Sender sees own held message | the message is shown with status held | K-6.2.1 |
| T-COM-008 | API | community HTTP API | Stranger gets not found | status is 404 E_NOT_FOUND | K-6.2.1 |
| T-COM-009 | integration | community with database or fakes | Allow publishes a message | status is published | K-6.2.1 |
| T-COM-010 | integration | community with database or fakes | Flag holds a message | status is held and one queue item was sent | K-6.2.1 |
| T-COM-011 | integration | community with database or fakes | Trust down holds a message | status is held and the recipient sees nothing | K-6.2.1 |
| T-COM-012 | integration | community with database or fakes | Slow trust holds a message | status is held after 2000 ms | K-6.2.1 |
| T-COM-013 | integration | community with database or fakes | Moderation down retries | the item is resent and the message stays held | K-6.2.1 |
| T-COM-032 | API | community HTTP API | Moderation sets a message | the recipient sees it | K-6.2.1 |
| T-COM-033 | API | community HTTP API | Other token refused | status is 403 E_FORBIDDEN | K-6.2.1 |
| T-COM-014 | API | community HTTP API | Eligible buyer reviews | status is 201 with a status | K-6.4.1 |
| T-COM-015 | API | community HTTP API | No order no review | status is 403 E_FORBIDDEN | K-6.4.1 |
| T-COM-016 | API | community HTTP API | One review per listing | status is 409 E_CONFLICT | K-6.4.1 |
| T-COM-017 | integration | community with database or fakes | Orders unavailable refuses | status is 503 E_UPSTREAM and nothing is saved | K-6.4.1 |
| T-COM-018 | API | community HTTP API | Only published reviews | only the published one is returned | K-6.4.1 |
| T-COM-019 | API | community HTTP API | Negative label stays visible | the review is returned with label negative | K-6.4.1 |
| T-COM-020 | API | community HTTP API | Summary numbers | count is 6 and positive share is 5 of 6 | K-6.4.1 |
| T-COM-021 | API | community HTTP API | Few reviews note | fewReviews is true | K-6.4.1 |
| T-COM-022 | API | community HTTP API | Empty summary | counts are 0 and the share is absent | K-6.4.1 |
| T-COM-023 | API | community HTTP API | Seller summary | the counts cover both listings | K-6.4.1 |
| T-COM-024 | API | community HTTP API | Trend has 8 weeks | 8 entries are returned and empty weeks have count 0 | K-6.4.1 |
| T-COM-025 | API | community HTTP API | Trend is private | status is 403 E_FORBIDDEN | K-6.4.1 |
| T-COM-026 | integration | community with database or fakes | Disagreement queues at low priority | the review is published and a low-priority item was sent | K-6.4.1 |
| T-COM-027 | API | community HTTP API | Rejection blocks the review | the review disappears from the list | K-6.4.1 |
| T-COM-028 | integration | community with database or fakes | Flag holds a review | status is held and one queue item was sent | K-6.4.1 |
| T-COM-029 | integration | community with database or fakes | Trust down holds a review | status is held and the list does not show it | K-6.4.1 |
| T-COM-030 | integration | community with database or fakes | Slow trust holds a review | status is held after 2000 ms | K-6.4.1 |
| T-COM-031 | integration | community with database or fakes | Invalid trust body holds a review | status is held | K-6.4.1 |
| T-COM-034 | integration | community with database or fakes | Seed creates 8 reviews | 8 reviews exist and one has a low-priority queue item | K-6.4.1 |
| T-COM-035 | integration | community with database or fakes | Seed twice | the count is still 8 | K-6.4.1 |
| T-WEB-028 | e2e | Playwright, web | Buyer messages a seller | the thread appears with a status | K-6.3.1 |
| T-WEB-029 | e2e | Playwright, web | Seller reads the inbox | the thread and message are shown as text | K-6.3.1 |
| T-WEB-030 | component | web component | Injection-like text is plain | the text is shown unchanged and nothing is executed | K-6.3.1 |
| T-WEB-039 | e2e | Playwright, web | Summary with count | the page shows the share and the text of 6 reviews | K-6.5.1 |
| T-WEB-040 | component | web component | Few reviews note | the few-reviews note is shown | K-6.5.1 |
| T-WEB-041 | component | web component | Model note is present | the note about the model and no neutral class is present | K-6.5.1 |
| T-WEB-042 | e2e | Playwright, web | Eligible buyer sees the form | the review form is shown | K-6.5.1 |
| T-WEB-043 | e2e | Playwright, web | Others see no form | a short reason is shown instead of the form | K-6.5.1 |
| T-WEB-044 | component | web component | Stars by keyboard | the rating changes and is announced | K-6.5.1 |
| T-WEB-045 | e2e | Playwright, web | Trend table | a table of 8 weeks is shown | K-6.5.1 |

### Requirement covered by each test

Each ID above covers exactly one requirement. This table is the coverage map.

| Requirement | IDs |
|---|---|
| F-COM-01 | T-COM-001, T-COM-002, T-COM-003, T-COM-004, T-COM-005 |
| F-COM-02 | T-COM-006, T-COM-007, T-COM-008 |
| F-COM-03 | T-COM-009, T-COM-010, T-COM-011, T-COM-012, T-COM-013 |
| F-COM-10 | T-COM-032, T-COM-033 |
| F-COM-04 | T-COM-014, T-COM-015, T-COM-016, T-COM-017 |
| F-COM-05 | T-COM-018, T-COM-019 |
| F-COM-06 | T-COM-020, T-COM-021, T-COM-022 |
| F-COM-07 | T-COM-023, T-COM-024, T-COM-025 |
| F-COM-08 | T-COM-026, T-COM-027 |
| F-COM-09 | T-COM-028, T-COM-029, T-COM-030, T-COM-031 |
| F-COM-11 | T-COM-034, T-COM-035 |
| F-WEB-12 | T-WEB-028, T-WEB-029, T-WEB-030 |
| F-WEB-17 | T-WEB-039, T-WEB-040, T-WEB-041 |
| F-WEB-18 | T-WEB-042, T-WEB-043, T-WEB-044 |
| F-WEB-19 | T-WEB-045 |

### 4.1 Pattern tests run in this service

The following rolled-out rules are tested here with the T-IDs defined in the platform design: NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03. Test titles read `T-xxx-nnn: [community] ...`.


Also tested here: NF-SEC-15 (T-SEC-028, T-SEC-029) and NF-SEC-17 (T-SEC-032, T-SEC-033). Test titles read `T-xxx-nnn: [community] ...`.
