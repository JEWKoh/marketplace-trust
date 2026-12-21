# Part 8: Fraud scoring added to trust and orders: requirements

Requirements follow FRAMEWORK.md section 2.1. Contracts, error codes, constants and the zero trust tables are defined once in SPEC.md and are not repeated here. Status: planning only, nothing is built.

Part 8: Fraud scoring added to trust and orders.

Needs: Parts 1 to 7 (orders from Part 4, trust from Part 5, moderation from Part 7)

When a service it calls is down: If trust is down, slower than 2000 ms or invalid, the order is held and the buyer sees Under review. If moderation is down the order stays held and is resent every 60 seconds. If catalog or identity is down, behaviour is as in Part 4.

### F-ORD-06: Order decision handling and fail-safe   (Part 8)

- R1. WHEN trust returns allow THE system SHALL confirm the order (status published), flag SHALL hold it and queue it, and block SHALL block it and queue it.
- R2. IF trust is down, slower than 2000 ms or invalid THEN THE system SHALL keep the order held.
- R3. IF moderation is down THEN THE system SHALL keep the order held and retry every 60 seconds.
- R4. WHILE an order is not published THE system SHALL show the buyer the text Under review and SHALL NOT count it as a confirmed order.

Out of scope: nothing beyond what the lines above state.

### F-TRU-12: Synthetic order generator   (Part 8)

- R1. WHEN the generator runs with seed 42 THE system SHALL create 200000 orders with a documented fraud rate of 3 percent and documented rules plus 2 percent label noise.
- R2. THE same seed SHALL give byte-identical output.
- R3. THE documentation SHALL state that results show how well a model recovers the generator's rules and say nothing about real fraud.

Out of scope: nothing beyond what the lines above state.

### F-TRU-13: Fraud model and cost-based threshold   (Part 8)

- R1. WHEN the fraud model is trained THE system SHALL split stratified 60, 20, 20 into train, validation and test, and keep the true class balance without resampling.
- R2. THE system SHALL compute total cost for thresholds from 0.05 to 0.95 in steps of 0.05, using 50 units for a missed fraud and 5 units for a wrongly held order, and write the table to metrics.json.
- R3. THE system SHALL pick the threshold with the lowest validation cost and report the test cost at that threshold next to the cost of holding nothing and of holding everything.
- R4. THE fraud model SHALL be a decision tree with a depth from 2 to 6 and at least 50 training rows in every leaf. THE depth SHALL be chosen by the lowest validation cost, the test split SHALL NOT take part in any choice, and metrics.json SHALL name the chosen depth and the validation cost of every depth tried (D-93).
- R5. THE fraud score SHALL be the leaf value of the tree, so it SHALL NOT be larger than the largest leaf value of the model file and an order outside the training range SHALL NOT score about 1.0 (D-93).

Out of scope: nothing beyond what the lines above state.

### F-TRU-07: Fraud score for an order   (Part 8)

- R1. WHEN an order summary is posted THE system SHALL return a fraud probability and a decision using the threshold stored with the model.
- R2. WHEN the probability is at or above the stored flag threshold and below 0.9 THE system SHALL return flag, and WHEN it is 0.9 or more THE system SHALL return block.
- R3. IF a feature is missing, not a number or out of range THEN THE system SHALL return E_VALIDATION.

Out of scope: nothing beyond what the lines above state.

### F-WEB-22: Held orders and order items on web   (Part 8)

- R1. WHEN an order is held or blocked THE system SHALL show the buyer Under review or Not confirmed in words, and WHEN a moderator opens an order item THE system SHALL show a text summary with total, item count and fraud score, and no address.

Out of scope: nothing beyond what the lines above state.
