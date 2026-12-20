# Part 8: Fraud scoring added to trust and orders: design

Format: FRAMEWORK.md sections 2.1 to 2.4 and SPEC.md section 24: four sections (1 overview and flow, 2 interfaces, 3 functional test specs, 4 technical test specs), each test row pointing to a K task. Contracts, error codes and shared numbers are in SPEC.md.

## 1. Overview and flow

This Part adds fraud scoring. Trust gets the synthetic order generator, the fraud model with its cost threshold and the order scoring endpoint (F-TRU-07, F-TRU-12, F-TRU-13). Orders replaces its temporary `PublishAllScorer` with a trust client and a moderation client (F-ORD-06). Web shows held orders as Under review and shows order items in the moderator queue (F-WEB-22).

```
buyer -> web -> orders: place order
                     |-> catalog: read prices
                     |-> trust: POST /v1/orders/score (timeout 2000 ms)
                     |      allow          -> order confirmed
                     |      flag, down, slow or invalid -> order held, shown as Under review
                     |-> moderation: queue item (held orders; resent every 60 s while moderation is down)
```

Out of scope: real fraud data, real payment data, storing fraud scores in trust. The model is trained on synthetic orders only and the web page says so.

## 2. Interfaces

### 2.1 Order scoring endpoint

The endpoint `POST /v1/orders/score` (callers: orders, token `orders_to_trust`), its request and response schemas, its errors and its trust boundaries are written once with the rest of the trust service in `part-5-trust/design.md` section 2. This Part builds the endpoint (batch 8.3) and the model behind it (batch 8.2).

### 2.2 Orders client

The orders endpoints, errors and data are in `part-4-orders/design.md` section 2. This Part adds the trust client and the moderation client with their fakes and the fail-safe path (batch 8.4). Timeouts and the 60 second resend are the numbers in SPEC.md section 4.

### 2.3 Web pages for this Part

The web pages for this Part are specified in the web sections of `part-1-platform/design.md` section 2.5 (pages, folders, state ownership, errors and trust boundaries); the rows below cover F-WEB-22.

## 3. Functional test specs

### 3.1 F table

| F-ID | Requirement (title) | Scenario file | Part |
|---|---|---|---|
| F-TRU-12 | Synthetic order generator | trust/features/trust.feature | 8 |
| F-TRU-13 | Fraud model and cost-based threshold | trust/features/trust.feature | 8 |
| F-TRU-07 | Fraud score for an order | trust/features/trust.feature | 8 |
| F-ORD-06 | Order decision handling and fail-safe | orders/features/orders.feature | 8 |
| F-WEB-22 | Held orders and order items on web | web/features/web.feature | 8 |

### 3.2 Scenarios

| ID | Scenario | Given | When | Then | Task |
|---|---|---|---|---|---|
| F-TRU-12 | Same seed same data | seed 42 | the generator runs twice | the outputs are identical | K-8.2.2 |
| F-TRU-12 | Fraud rate is documented | a generated file | the fraud share is counted | it is within 0.5 points of 3 percent | K-8.2.2 |
| F-TRU-12 | Rules are documented | the generator source | the documented rule list is compared with the code constants | every rule appears in both | K-8.2.2 |
| F-TRU-13 | Cost table is complete | validation predictions | the table is built | it has 19 rows with false positives, false negatives and total cost | K-8.2.2 |
| F-TRU-13 | Lowest cost is chosen | a table with known costs | the chooser runs | it returns the row with the lowest cost | K-8.2.2 |
| F-TRU-13 | Baselines are costed | test predictions | costs are computed | hold-nothing and hold-everything costs are reported | K-8.2.2 |
| F-TRU-07 | Risky order is flagged | the fraud model is loaded | an order with the generator's risky pattern is scored | the decision is flag or block | K-8.3.2 |
| F-TRU-07 | Normal order is allowed | the fraud model is loaded | a typical order is scored | the decision is allow | K-8.3.2 |
| F-TRU-07 | Missing feature is refused | any state | a body without order_total_cents is posted | status is 400 E_VALIDATION | K-8.3.2 |
| F-ORD-06 | Allow confirms | a fake trust that allows | an order is placed | status is published | K-8.4.2 |
| F-ORD-06 | Flag holds and queues | a fake trust that flags | an order is placed | status is held and one queue item was sent | K-8.4.2 |
| F-ORD-06 | Trust down holds | a trust that refuses connections | an order is placed | status is held | K-8.4.2 |
| F-ORD-06 | Slow trust holds | a trust that answers after 2500 ms | an order is placed | status is held after 2000 ms | K-8.4.2 |
| F-ORD-06 | Moderation down retries | a flagged order and moderation down | 60 seconds pass on a fake clock | the item is resent and the order stays held | K-8.4.2 |
| F-WEB-22 | Buyer sees Under review | a flagged order | the buyer opens history | the status words Under review are shown | K-8.5.2 |
| F-WEB-22 | Moderator sees order summary | an open order item | the moderator opens it | total, item count and score are shown and no address | K-8.5.2 |

## 4. Technical test specs

| T-ID | F-ID | Level | Component | Case | Expected | Task |
|---|---|---|---|---|---|---|
| T-TRU-030 | F-TRU-12 | unit | trust module | Same seed same data | the outputs are identical | K-8.2.1 |
| T-TRU-031 | F-TRU-12 | unit | trust module | Fraud rate is documented | it is within 0.5 points of 3 percent | K-8.2.1 |
| T-TRU-032 | F-TRU-12 | unit | trust module | Rules are documented | every rule appears in both | K-8.2.1 |
| T-TRU-033 | F-TRU-13 | unit | trust module | Cost table is complete | it has 19 rows with false positives, false negatives and total cost | K-8.2.1 |
| T-TRU-034 | F-TRU-13 | unit | trust module | Lowest cost is chosen | it returns the row with the lowest cost | K-8.2.1 |
| T-TRU-035 | F-TRU-13 | unit | trust module | Baselines are costed | hold-nothing and hold-everything costs are reported | K-8.2.1 |
| T-TRU-017 | F-TRU-07 | API | trust HTTP API | Risky order is flagged | the decision is flag or block | K-8.3.1 |
| T-TRU-018 | F-TRU-07 | API | trust HTTP API | Normal order is allowed | the decision is allow | K-8.3.1 |
| T-TRU-019 | F-TRU-07 | API | trust HTTP API | Missing feature is refused | status is 400 E_VALIDATION | K-8.3.1 |
| T-ORD-015 | F-ORD-06 | integration | orders with database or fakes | Allow confirms | status is published | K-8.4.1 |
| T-ORD-016 | F-ORD-06 | integration | orders with database or fakes | Flag holds and queues | status is held and one queue item was sent | K-8.4.1 |
| T-ORD-017 | F-ORD-06 | integration | orders with database or fakes | Trust down holds | status is held | K-8.4.1 |
| T-ORD-018 | F-ORD-06 | integration | orders with database or fakes | Slow trust holds | status is held after 2000 ms | K-8.4.1 |
| T-ORD-019 | F-ORD-06 | integration | orders with database or fakes | Moderation down retries | the item is resent and the order stays held | K-8.4.1 |
| T-WEB-051 | F-WEB-22 | e2e | Playwright, web | Buyer sees Under review | the status words Under review are shown | K-8.5.1 |
| T-WEB-052 | F-WEB-22 | e2e | Playwright, web | Moderator sees order summary | total, item count and score are shown and no address | K-8.5.1 |
