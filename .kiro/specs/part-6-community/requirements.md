# Part 6: Community with messages, reviews and sentiment: requirements

Requirements follow FRAMEWORK.md section 2.1. Contracts, error codes, constants and the zero trust tables are defined once in SPEC.md and are not repeated here. Status: planning only, nothing is built.

Part 6: Community with messages, reviews and sentiment.

Needs: Parts 1 to 5 (identity, catalog, orders for review eligibility, trust for text scores)

When a service it calls is down: Trust down: the message or review is held with trust_unavailable. Orders down: a review is refused with E_UPSTREAM because eligibility must be confirmed. Catalog down: a new message or review is refused with E_UPSTREAM, existing published items are still read. Identity down: E_UPSTREAM. Moderation does not exist yet: items stay held and are resent every 60 seconds.

### F-COM-01: Send a message about a listing   (Part 6)

- R1. WHEN a signed-in user other than the seller sends a message of 1 to 1000 characters about a published listing THE system SHALL save it as pending, score it, set the status and return it.
- R2. WHEN the seller replies in an existing thread THE system SHALL save and score the reply the same way.
- R3. IF the listing is not published or does not exist THEN THE system SHALL return E_NOT_FOUND.
- R4. IF the sender is the seller of the listing and no thread exists THEN THE system SHALL return E_FORBIDDEN.
- R5. WHEN a user sends more than 10 messages in 60 seconds, or one client IP more than 20, THE system SHALL return E_RATE_LIMIT.

Out of scope: nothing beyond what the lines above state.

### F-COM-02: Inbox and threads   (Part 6)

- R1. WHEN a user opens the inbox THE system SHALL list own threads (one per listing and buyer), newest first.
- R2. WHEN a user opens a thread THE system SHALL show published messages of both sides and the user's own held or blocked messages with their status.
- R3. IF the user is not a participant THEN THE system SHALL return E_NOT_FOUND.

Out of scope: nothing beyond what the lines above state.

### F-COM-03: Message decision handling and fail-safe   (Part 6)

- R1. WHEN trust returns allow THE system SHALL publish the message, flag SHALL hold it and queue it, and block SHALL block it and queue it.
- R2. IF trust is down, slower than 2000 ms or invalid THEN THE system SHALL keep the message held.
- R3. IF moderation is down THEN THE system SHALL keep the message held and retry every 60 seconds.
- R4. WHILE a message is not published THE system SHALL NOT show it to the recipient.

Out of scope: nothing beyond what the lines above state.

### F-COM-10: Internal status endpoints   (Part 6)

- R1. WHEN moderation asks to set a message or review to published or blocked THE system SHALL apply the change if allowed and answer success again for a repeat.
- R2. IF the caller is not moderation THEN THE system SHALL return E_FORBIDDEN.

Out of scope: nothing beyond what the lines above state.

### F-COM-04: Write a product review   (Part 6)

- R1. WHEN a buyer with a confirmed order for the listing submits 1 to 5 stars and 1 to 1000 characters THE system SHALL save the review as pending, score it, set the status and return it.
- R2. IF orders says the buyer has no confirmed order for the listing THEN THE system SHALL return E_FORBIDDEN.
- R3. IF the buyer already reviewed the listing THEN THE system SHALL return E_CONFLICT.

Out of scope: nothing beyond what the lines above state.

### F-COM-05: Product reviews list   (Part 6)

- R1. WHEN anyone asks for a product's reviews THE system SHALL return published reviews, newest first, 10 per page, each with stars, text, author display name and sentiment label.
- R2. THE system SHALL NOT hide a published review because of its sentiment label.

Out of scope: nothing beyond what the lines above state.

### F-COM-06: Product sentiment summary   (Part 6)

- R1. WHEN anyone asks for a product summary THE system SHALL return the published review count, average stars, counts of positive, mixed and negative, and the positive share of all published reviews.
- R2. WHEN the count is below 5 THE system SHALL set fewReviews true.
- R3. WHEN the count is 0 THE system SHALL return zero counts and no share.

Out of scope: nothing beyond what the lines above state.

### F-COM-07: Seller sentiment summary and trend   (Part 6)

- R1. WHEN anyone asks for a seller summary THE system SHALL return the same summary fields over all published reviews of that seller's listings.
- R2. WHEN the seller asks for the trend THE system SHALL return the last 8 weeks (weeks start Monday, UTC) with review count and positive share per week.
- R3. IF another user asks for a seller's trend THEN THE system SHALL return E_FORBIDDEN.

Out of scope: nothing beyond what the lines above state.

### F-COM-08: Disagreement signal   (Part 6)

- R1. WHEN trust returns disagreement true THE system SHALL publish the review if the decision is allow and send a low-priority queue item to moderation.
- R2. IF a moderator rejects that item THEN THE system SHALL set the review blocked.

Out of scope: nothing beyond what the lines above state.

### F-COM-09: Review decision handling and fail-safe   (Part 6)

- R1. WHEN trust returns allow THE system SHALL publish the review, flag SHALL hold it and queue it, and block SHALL block it and queue it.
- R2. IF trust is down, slower than 2000 ms or invalid THEN THE system SHALL keep the review held.
- R3. IF moderation is down THEN THE system SHALL keep the review held and retry every 60 seconds.

Out of scope: nothing beyond what the lines above state.

### F-COM-11: Seeded reviews   (Part 6)

- R1. WHEN the seed script runs with trust and orders running THE system SHALL create 8 reviews through the normal scoring path, including one whose stars and text disagree, and a second run SHALL change nothing.

Out of scope: nothing beyond what the lines above state.

### F-WEB-12: Inbox and message seller   (Part 6)

- R1. WHEN a user opens a product page THE system SHALL offer Message seller, and WHEN submitted THE system SHALL show the status of the message in words.
- R2. WHEN a user opens the inbox THE system SHALL list threads and show messages as plain text.

Out of scope: nothing beyond what the lines above state.

### F-WEB-17: Reviews and sentiment on pages   (Part 6)

- R1. WHEN a product or seller page loads THE system SHALL show the review list, the sentiment summary as Share positive with the number of reviews, and a note when there are fewer than 5 reviews.
- R2. WHEN a review has label mixed THE system SHALL show the word Mixed, and THE system SHALL NOT hide any published review.
- R3. THE page SHALL say that the label comes from a model without a neutral class.

Out of scope: nothing beyond what the lines above state.

### F-WEB-18: Write a review   (Part 6)

- R1. WHEN a buyer with a confirmed order opens a product THE system SHALL show the review form with a star control, and for other users THE system SHALL show a short reason instead.
- R2. WHEN the review is saved THE system SHALL show its status in words.

Out of scope: nothing beyond what the lines above state.

### F-WEB-19: Seller sentiment trend   (Part 6)

- R1. WHEN a seller opens the dashboard THE system SHALL show a text table and a simple chart of the last 8 weeks of positive share, with the review count per week.

Out of scope: nothing beyond what the lines above state.
