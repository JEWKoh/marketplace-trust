# Orders: design

Format: FRAMEWORK.md section 2.3 and the design-document pattern recorded in DECISIONS.md D-29 (scope, technical design, functional test specs, technical test specs, each row pointing to a task). Contracts, error codes and shared numbers are in SPEC.md.

## 1. Scope

Port 4004. TypeScript, Express 5. Owns fake orders and their status in the `orders` schema.

No payment is taken. The payment step accepts only the method `demo`. Prices are read from catalog at order time and the total is computed here. Orders store a snapshot of title and unit price per line (no cross-schema join).

In Part 5 there is no fraud scoring and the scorer returns allow (`PublishAllScorer`). K-6.3.2 deletes it and wires the trust and moderation clients.

Out of scope: shipping, stock, refunds, invoices, email, real payment data.

## 2. Technical design

### 2.1 Endpoints

| Method | Path | Caller roles | Request schema | Response schema | Errors | F-IDs |
|---|---|---|---|---|---|---|
| GET | /health | anyone | none | HealthResponse | none | NF-OBS-02 |
| POST | /v1/orders | buyer, seller or moderator who is signed in (not the owner of a listed item) | PlaceOrder (lines 1 to 10 of listingId and quantity 1 to 10, address, payment `{ method: "demo" }`) | Order | E_VALIDATION, E_FORBIDDEN, E_UPSTREAM | F-ORD-01, F-ORD-02, F-ORD-06 |
| GET | /v1/orders | signed-in user | page | OrderPage | E_UNAUTHENTICATED | F-ORD-03 |
| GET | /v1/orders/{id} | owner | none | Order | E_NOT_FOUND | F-ORD-03 |
| GET | /v1/seller/orders | seller | page | SellerOrderPage | E_FORBIDDEN | F-ORD-04 |
| GET | /internal/v1/eligibility?buyerId=&listingId= | community | none | Eligibility | E_SERVICE_AUTH, E_FORBIDDEN | F-ORD-05 |
| PATCH | /internal/v1/orders/{id}/status | moderation | StatusChange | StatusResult | E_FORBIDDEN, E_CONFLICT, E_NOT_FOUND | F-ORD-07 |

### 2.2 Errors

| Code | HTTP | When | Safe message |
|---|---|---|---|
| E_VALIDATION | 400 | Body fails the strict schema, a price or card-like field or digit run is present, listing not published | The request is not valid. |
| E_SERVICE_AUTH | 401 | Bearer token missing or wrong | Service authentication failed. |
| E_UNAUTHENTICATED | 401 | No valid session | Please sign in. |
| E_FORBIDDEN | 403 | Ordering own listing, not a seller, token not allowed | You are not allowed to do this. |
| E_NOT_FOUND | 404 | Order not visible to the caller | Not found. |
| E_CONFLICT | 409 | Status transition not allowed | The item is not in a state that allows this. |
| E_TOO_LARGE | 413 | Body over 16384 bytes | The request is too large. |
| E_RATE_LIMIT | 429 | Address or client IP limit | Too many requests. Try again later. |
| E_UPSTREAM | 503 | Catalog or identity unreachable or invalid before saving | A required service is not available. |
| E_INTERNAL | 500 | Unexpected error | Something went wrong. |

### 2.3 Trust boundaries

- Receives `web_to_orders`, `community_to_orders`, `moderation_to_orders`. Sends `orders_to_identity`, `orders_to_catalog`, `orders_to_trust`, `orders_to_moderation`.
- Fraud features come from the order and from identity's account creation time. They are computed here and sent to trust as numbers. Order text and address are never sent to trust.
- The sellers' view has no address. The queue item sent to moderation holds a text summary (total, item count, fraud score) and no address.

### 2.4 Data

Schema `orders`, role `orders_svc`. Tables `orders` and `order_lines`. Order status uses the shared vocabulary (pending, published, held, blocked) where published means confirmed. The 60 second timer works as in catalog. Features `orders_last_24h` and `country_changed` are computed from this schema.

Seed: `src/seed.ts` creates 6 confirmed orders for the seeded buyers directly in this schema.

## 3. Functional test specs

### 3.1 F table

| F-ID | Requirement (title) | Scenario file | Part |
|---|---|---|---|
| F-ORD-01 | Place an order | orders/features/orders.feature | 5 |
| F-ORD-02 | Fake payment takes no card data | orders/features/orders.feature | 5 |
| F-ORD-03 | Order history and detail | orders/features/orders.feature | 5 |
| F-ORD-04 | Seller order view | orders/features/orders.feature | 5 |
| F-ORD-05 | Eligibility check for reviews | orders/features/orders.feature | 5 |
| F-ORD-07 | Internal status endpoint and seed | orders/features/orders.feature | 5 |
| F-ORD-06 | Order decision handling and fail-safe | orders/features/orders.feature | 6 |

### 3.2 Scenarios

| ID | Scenario | Given | When | Then | Task |
|---|---|---|---|---|---|
| F-ORD-01 | Order is placed | two published listings and a buyer | the buyer posts the lines and an address | status is 201 and the total equals the catalog prices | K-5.3.2 |
| F-ORD-01 | Client price is refused | a buyer | the body contains a price field | status is 400 E_VALIDATION | K-5.3.2 |
| F-ORD-01 | Own listing is refused | a seller who owns a listing | the seller orders it | status is 403 E_FORBIDDEN | K-5.3.2 |
| F-ORD-01 | Catalog down refuses | a catalog that is down | an order is posted | status is 503 E_UPSTREAM and nothing is saved | K-5.3.2 |
| F-ORD-02 | Demo method is accepted | a valid order | the payment method is demo | the order is created | K-5.3.2 |
| F-ORD-02 | Card-like field is refused | a valid order | the body has a cardNumber field | status is 400 E_VALIDATION | K-5.3.2 |
| F-ORD-02 | Digit run is refused | a valid order | the address line contains 16 digits in a row | status is 400 E_VALIDATION | K-5.3.2 |
| F-ORD-03 | Own history | a buyer with 3 orders | the buyer lists orders | 3 orders are returned newest first | K-5.3.2 |
| F-ORD-03 | Other buyer's order | an order of buyer A | buyer B requests it | status is 404 E_NOT_FOUND | K-5.3.2 |
| F-ORD-04 | Seller sees own lines | an order with lines from two sellers | seller A lists orders | only seller A's lines are returned | K-5.3.2 |
| F-ORD-04 | Address is never exposed | an order with an address | the seller lists orders | the response has no address field | K-5.3.2 |
| F-ORD-05 | Confirmed order is eligible | a confirmed order | community asks | eligible is true | K-5.3.2 |
| F-ORD-05 | Held order is not eligible | a held order | community asks | eligible is false | K-5.3.2 |
| F-ORD-05 | Other token refused | any state | the catalog token asks | status is 403 E_FORBIDDEN | K-5.3.2 |
| F-ORD-07 | Moderation confirms an order | a held order | the moderation token sets published | status is published | K-5.3.2 |
| F-ORD-07 | Seed is idempotent | the seed has run | it runs again | there are still 6 orders | K-5.3.2 |
| F-ORD-06 | Allow confirms | a fake trust that allows | an order is placed | status is published | K-6.3.2 |
| F-ORD-06 | Flag holds and queues | a fake trust that flags | an order is placed | status is held and one queue item was sent | K-6.3.2 |
| F-ORD-06 | Trust down holds | a trust that refuses connections | an order is placed | status is held | K-6.3.2 |
| F-ORD-06 | Slow trust holds | a trust that answers after 2500 ms | an order is placed | status is held after 2000 ms | K-6.3.2 |
| F-ORD-06 | Moderation down retries | a flagged order and moderation down | 60 seconds pass on a fake clock | the item is resent and the order stays held | K-6.3.2 |

## 4. Technical test specs

| T-ID | F-ID | Level | Component | Case | Expected | Task |
|---|---|---|---|---|---|---|
| T-ORD-001 | F-ORD-01 | API | orders HTTP API | Order is placed | status is 201 and the total equals the catalog prices | K-5.3.1 |
| T-ORD-002 | F-ORD-01 | API | orders HTTP API | Client price is refused | status is 400 E_VALIDATION | K-5.3.1 |
| T-ORD-003 | F-ORD-01 | API | orders HTTP API | Own listing is refused | status is 403 E_FORBIDDEN | K-5.3.1 |
| T-ORD-004 | F-ORD-01 | integration | orders with database or fakes | Catalog down refuses | status is 503 E_UPSTREAM and nothing is saved | K-5.3.1 |
| T-ORD-005 | F-ORD-02 | API | orders HTTP API | Demo method is accepted | the order is created | K-5.3.1 |
| T-ORD-006 | F-ORD-02 | API | orders HTTP API | Card-like field is refused | status is 400 E_VALIDATION | K-5.3.1 |
| T-ORD-007 | F-ORD-02 | API | orders HTTP API | Digit run is refused | status is 400 E_VALIDATION | K-5.3.1 |
| T-ORD-008 | F-ORD-03 | API | orders HTTP API | Own history | 3 orders are returned newest first | K-5.3.1 |
| T-ORD-009 | F-ORD-03 | API | orders HTTP API | Other buyer's order | status is 404 E_NOT_FOUND | K-5.3.1 |
| T-ORD-010 | F-ORD-04 | API | orders HTTP API | Seller sees own lines | only seller A's lines are returned | K-5.3.1 |
| T-ORD-011 | F-ORD-04 | API | orders HTTP API | Address is never exposed | the response has no address field | K-5.3.1 |
| T-ORD-012 | F-ORD-05 | API | orders HTTP API | Confirmed order is eligible | eligible is true | K-5.3.1 |
| T-ORD-013 | F-ORD-05 | API | orders HTTP API | Held order is not eligible | eligible is false | K-5.3.1 |
| T-ORD-014 | F-ORD-05 | API | orders HTTP API | Other token refused | status is 403 E_FORBIDDEN | K-5.3.1 |
| T-ORD-020 | F-ORD-07 | API | orders HTTP API | Moderation confirms an order | status is published | K-5.3.1 |
| T-ORD-021 | F-ORD-07 | integration | orders with database or fakes | Seed is idempotent | there are still 6 orders | K-5.3.1 |
| T-ORD-015 | F-ORD-06 | integration | orders with database or fakes | Allow confirms | status is published | K-6.3.1 |
| T-ORD-016 | F-ORD-06 | integration | orders with database or fakes | Flag holds and queues | status is held and one queue item was sent | K-6.3.1 |
| T-ORD-017 | F-ORD-06 | integration | orders with database or fakes | Trust down holds | status is held | K-6.3.1 |
| T-ORD-018 | F-ORD-06 | integration | orders with database or fakes | Slow trust holds | status is held after 2000 ms | K-6.3.1 |
| T-ORD-019 | F-ORD-06 | integration | orders with database or fakes | Moderation down retries | the item is resent and the order stays held | K-6.3.1 |

### 4.1 Pattern tests run in this service

The following rolled-out rules are tested here with the T-IDs defined in the platform design: NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03. Test titles read `T-xxx-nnn: [orders] ...`.
