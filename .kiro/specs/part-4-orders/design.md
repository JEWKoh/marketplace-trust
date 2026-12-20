# Part 4: Orders with cart and fake checkout: design

Format: the four sections required by SPEC.md section 24 and FRAMEWORK.md section 2.1 (1 scope, 2 technical design, 3 functional test specs, 4 technical test specs). Every test row points to a K task, and tests reference an ID from this file. Contracts, error codes and shared numbers are in SPEC.md.

## 1. Scope

Owns fake orders and their status in the `orders` schema.

No payment is taken. The payment step accepts only the method `demo`. Prices are read from catalog at order time and the total is computed here. Orders store a snapshot of title and unit price per line (no cross-schema join).

In Part 4 there is no fraud scoring and the scorer returns allow (`PublishAllScorer`), so a saved order becomes published (confirmed) at once. F-ORD-06 (decision handling and fail-safe) belongs to Part 8: K-8.4.2 deletes the scorer and wires the trust and moderation clients.

Out of scope: shipping, stock, refunds, invoices, email, real payment data.

## 2. Technical design

### Components and data flow

Port 4004. TypeScript, Express 5, laid out like `catalog/` (SPEC.md section 15). The contracts in `contracts/orders/` (a zod schema, a valid and an invalid example per endpoint, SPEC.md section 5.1) are written with the failing tests in K-4.2.1, and orders and web pass the same examples (NF-CON-01). Orders keeps its own zod copies in `src/domain/schemas.ts`, as identity and catalog do (D-54, D-56). Responses of identity and catalog are validated on receipt and an invalid one counts as unavailable (NF-ZT-05).

### 2.1 Endpoints

| Method | Path | Caller roles | Request schema | Response schema | Errors | F-IDs |
|---|---|---|---|---|---|---|
| GET | /health | anyone | none | HealthResponse | none | NF-OBS-02 |
| POST | /v1/orders | buyer, seller or moderator who is signed in (not the owner of a listed item) | PlaceOrder (lines 1 to 10 of listingId and quantity 1 to 10, address, payment `{ method: "demo" }`) | Order | E_UNAUTHENTICATED, E_FORBIDDEN, E_VALIDATION, E_UPSTREAM | F-ORD-01, F-ORD-02 |
| GET | /v1/orders | signed-in user | page | OrderPage | E_UNAUTHENTICATED, E_VALIDATION, E_UPSTREAM | F-ORD-03 |
| GET | /v1/orders/{id} | owner | none | Order | E_UNAUTHENTICATED, E_VALIDATION, E_NOT_FOUND, E_UPSTREAM | F-ORD-03 |
| GET | /v1/seller/orders | seller | page | SellerOrderPage | E_UNAUTHENTICATED, E_FORBIDDEN, E_VALIDATION, E_UPSTREAM | F-ORD-04 |
| GET | /internal/v1/eligibility?buyerId=&listingId= | community | none | Eligibility | E_SERVICE_AUTH, E_FORBIDDEN, E_VALIDATION | F-ORD-05 |
| PATCH | /internal/v1/orders/{id}/status | moderation | StatusChange | StatusResult | E_SERVICE_AUTH, E_FORBIDDEN, E_VALIDATION, E_NOT_FOUND, E_CONFLICT | F-ORD-07 |

Every endpoint except `/health` also answers E_SERVICE_AUTH, E_TOO_LARGE, E_RATE_LIMIT and E_INTERNAL, in the check order of SPEC.md section 5.4. A repeat of the same status change returns success (SPEC.md section 5.5). A listing that catalog reports as published is orderable. The internal listing contract has no `archived` field (D-59), so Part 4 cannot refuse an archived listing; this is recorded as a limitation in D-60.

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

- Receives `web_to_orders`, `community_to_orders`, `moderation_to_orders`. In Part 4 it sends only `orders_to_identity` and `orders_to_catalog`, because it calls neither trust nor moderation yet (SPEC.md section 6.1 rule 2; D-56 did the same for catalog). `orders_to_trust` and `orders_to_moderation` are added in Part 8 (K-8.4.2).
- From Part 8: fraud features come from the order and from identity's account creation time. They are computed here and sent to trust as numbers. Order text and address are never sent to trust. The queue item sent to moderation holds a text summary (total, item count, fraud score) and no address.
- The sellers' view has no address in any part.
- The actor is the session user. No body carries a buyer id (NF-ZT-04). The buyer display name and the seller ids are copied from identity and catalog at order time.

### 2.4 Data

Schema `orders`, role `orders_svc`. Tables `orders` and `order_lines`. Order status uses the shared vocabulary (pending, published, held, blocked) where published means confirmed. Part 4 has no 60 second timer: nothing is held while the scorer returns allow, and the `queued` column is created and stays false (as D-56 did for catalog). K-8.4.2 adds the timer. The features `orders_last_24h` and `country_changed` are computed from this schema in Part 8.

Seed: `src/seed.ts` creates 6 confirmed orders for the seeded buyers directly in this schema. It looks up the buyer ids with `GET /internal/v1/users/lookup` (identity, `orders_to_identity`) and reads the seeded listings by their fixed ids with `GET /internal/v1/listings/{id}` (catalog, `orders_to_catalog`), and a second run changes nothing.

### 2.5 Web pages for this Part

The web pages for this Part are specified in the web sections of `part-1-platform/design.md` section 2.5 (pages, folders, state ownership, errors and trust boundaries); the rows below cover F-WEB-13, F-WEB-14, F-WEB-15, F-WEB-16, NF-ST-03.

## 3. Functional test specs

### 3.1 Requirements covered

| F-ID | Requirement (title) | Scenario file | Part |
|---|---|---|---|
| F-ORD-01 | Place an order | orders/features/orders.feature | 4 |
| F-ORD-02 | Fake payment takes no card data | orders/features/orders.feature | 4 |
| F-ORD-03 | Order history and detail | orders/features/orders.feature | 4 |
| F-ORD-04 | Seller order view | orders/features/orders.feature | 4 |
| F-ORD-05 | Eligibility check for reviews | orders/features/orders.feature | 4 |
| F-ORD-07 | Internal status endpoint and seed | orders/features/orders.feature | 4 |
| F-WEB-13 | Cart | web/features/web.feature | 4 |
| F-WEB-14 | Checkout and confirmation | web/features/web.feature | 4 |
| F-WEB-15 | Order history page | web/features/web.feature | 4 |
| F-WEB-16 | Seller dashboard orders | web/features/web.feature | 4 |
| NF-ST-03 | Compute, do not store | web/features/web.feature | 4 |

### 3.2 Scenarios

| ID | Scenario | Given | When | Then | Task |
|---|---|---|---|---|---|
| F-ORD-01 | Order is placed | two published listings and a buyer | the buyer posts the lines and an address | status is 201 and the total equals the catalog prices | K-4.2.2 |
| F-ORD-01 | Client price is refused | a buyer | the body contains a price field | status is 400 E_VALIDATION | K-4.2.2 |
| F-ORD-01 | Own listing is refused | a seller who owns a listing | the seller orders it | status is 403 E_FORBIDDEN | K-4.2.2 |
| F-ORD-01 | Catalog down refuses | a catalog that is down | an order is posted | status is 503 E_UPSTREAM and nothing is saved | K-4.2.2 |
| F-ORD-02 | Demo method is accepted | a valid order | the payment method is demo | the order is created | K-4.2.2 |
| F-ORD-02 | Card-like field is refused | a valid order | the body has a cardNumber field | status is 400 E_VALIDATION | K-4.2.2 |
| F-ORD-02 | Digit run is refused | a valid order | the address line contains 16 digits in a row | status is 400 E_VALIDATION | K-4.2.2 |
| F-ORD-03 | Own history | a buyer with 3 orders | the buyer lists orders | 3 orders are returned newest first | K-4.2.2 |
| F-ORD-03 | Other buyer's order | an order of buyer A | buyer B requests it | status is 404 E_NOT_FOUND | K-4.2.2 |
| F-ORD-04 | Seller sees own lines | an order with lines from two sellers | seller A lists orders | only seller A's lines are returned | K-4.2.2 |
| F-ORD-04 | Address is never exposed | an order with an address | the seller lists orders | the response has no address field | K-4.2.2 |
| F-ORD-05 | Confirmed order is eligible | a confirmed order | community asks | eligible is true | K-4.2.2 |
| F-ORD-05 | Held order is not eligible | a held order | community asks | eligible is false | K-4.2.2 |
| F-ORD-05 | Other token refused | any state | the catalog token asks | status is 403 E_FORBIDDEN | K-4.2.2 |
| F-ORD-07 | Moderation confirms an order | a held order | the moderation token sets published | status is published | K-4.2.2 |
| F-ORD-07 | Seed is idempotent | the seed has run | it runs again | there are still 6 orders | K-4.2.2 |
| F-WEB-13 | Add to cart | a product page | the user adds the product | the header count shows 1 | K-4.3.2 |
| F-WEB-13 | Corrupt storage is discarded | invalid JSON in local storage | the cart loads | the cart is empty and no error page is shown | K-4.3.2 |
| F-WEB-13 | Prices come from catalog | a stored cart line with a price field | the cart loads | the price field is ignored and the catalog price is shown | K-4.3.2 |
| F-WEB-14 | Checkout completes | a cart with one product | the buyer completes the address and demo payment | the confirmation shows the number and status | K-4.3.2 |
| F-WEB-14 | No card field exists | the payment step is rendered | its inputs are listed | no input accepts card data | K-4.3.2 |
| F-WEB-15 | History lists orders | a buyer with an order | the buyer opens history | the order is shown | K-4.3.2 |
| F-WEB-15 | Empty history | no orders | the page renders | the empty state is shown | K-4.3.2 |
| F-WEB-16 | Seller order lines | an order with a seller's listing | the seller opens the orders tab | the line is shown | K-4.3.2 |
| NF-ST-03 | Count is derived | a cart with two lines | the store is read | no count field exists and the header shows 2 | K-4.3.2 |

## 4. Technical test specs

| ID | Level | Component | Case | Expected | Task |
|---|---|---|---|---|---|
| T-ORD-001 | API | orders HTTP API | Order is placed | status is 201 and the total equals the catalog prices | K-4.2.1 |
| T-ORD-002 | API | orders HTTP API | Client price is refused | status is 400 E_VALIDATION | K-4.2.1 |
| T-ORD-003 | API | orders HTTP API | Own listing is refused | status is 403 E_FORBIDDEN | K-4.2.1 |
| T-ORD-004 | integration | orders with database or fakes | Catalog down refuses | status is 503 E_UPSTREAM and nothing is saved | K-4.2.1 |
| T-ORD-005 | API | orders HTTP API | Demo method is accepted | the order is created | K-4.2.1 |
| T-ORD-006 | API | orders HTTP API | Card-like field is refused | status is 400 E_VALIDATION | K-4.2.1 |
| T-ORD-007 | API | orders HTTP API | Digit run is refused | status is 400 E_VALIDATION | K-4.2.1 |
| T-ORD-008 | API | orders HTTP API | Own history | 3 orders are returned newest first | K-4.2.1 |
| T-ORD-009 | API | orders HTTP API | Other buyer's order | status is 404 E_NOT_FOUND | K-4.2.1 |
| T-ORD-010 | API | orders HTTP API | Seller sees own lines | only seller A's lines are returned | K-4.2.1 |
| T-ORD-011 | API | orders HTTP API | Address is never exposed | the response has no address field | K-4.2.1 |
| T-ORD-012 | API | orders HTTP API | Confirmed order is eligible | eligible is true | K-4.2.1 |
| T-ORD-013 | API | orders HTTP API | Held order is not eligible | eligible is false | K-4.2.1 |
| T-ORD-014 | API | orders HTTP API | Other token refused | status is 403 E_FORBIDDEN | K-4.2.1 |
| T-ORD-020 | API | orders HTTP API | Moderation confirms an order | status is published | K-4.2.1 |
| T-ORD-021 | integration | orders with database or fakes | Seed is idempotent | there are still 6 orders | K-4.2.1 |
| T-WEB-031 | e2e | Playwright, web | Add to cart | the header count shows 1 | K-4.3.1 |
| T-WEB-032 | component | web component | Corrupt storage is discarded | the cart is empty and no error page is shown | K-4.3.1 |
| T-WEB-033 | component | web component | Prices come from catalog | the price field is ignored and the catalog price is shown | K-4.3.1 |
| T-WEB-034 | e2e | Playwright, web | Checkout completes | the confirmation shows the number and status | K-4.3.1 |
| T-WEB-035 | component | web component | No card field exists | no input accepts card data | K-4.3.1 |
| T-WEB-036 | e2e | Playwright, web | History lists orders | the order is shown | K-4.3.1 |
| T-WEB-037 | component | web component | Empty history | the empty state is shown | K-4.3.1 |
| T-WEB-038 | e2e | Playwright, web | Seller order lines | the line is shown | K-4.3.1 |
| T-ST-003 | component | web component | Count is derived | no count field exists and the header shows 2 | K-4.3.1 |

### Requirement covered by each test

Each ID above covers exactly one requirement. This table is the coverage map.

| Requirement | IDs |
|---|---|
| F-ORD-01 | T-ORD-001, T-ORD-002, T-ORD-003, T-ORD-004 |
| F-ORD-02 | T-ORD-005, T-ORD-006, T-ORD-007 |
| F-ORD-03 | T-ORD-008, T-ORD-009 |
| F-ORD-04 | T-ORD-010, T-ORD-011 |
| F-ORD-05 | T-ORD-012, T-ORD-013, T-ORD-014 |
| F-ORD-07 | T-ORD-020, T-ORD-021 |
| F-WEB-13 | T-WEB-031, T-WEB-032, T-WEB-033 |
| F-WEB-14 | T-WEB-034, T-WEB-035 |
| F-WEB-15 | T-WEB-036, T-WEB-037 |
| F-WEB-16 | T-WEB-038 |
| NF-ST-03 | T-ST-003 |

### 4.1 Pattern tests run in this service

The following rolled-out rules are tested here with the T-IDs defined in the platform design: NF-OBS-01..NF-OBS-03, NF-SEC-01..NF-SEC-05, NF-SEC-11, NF-ZT-01..NF-ZT-06, NF-DAT-03, NF-FS-01, NF-FS-02, NF-COD-01, NF-COD-03. Test titles read `T-xxx-nnn: [orders] ...`.


Also tested here: NF-SEC-15 (T-SEC-028, T-SEC-029) and NF-SEC-17 (T-SEC-032, T-SEC-033). Test titles read `T-xxx-nnn: [orders] ...`.
