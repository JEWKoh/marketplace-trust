# Part 7: Moderation with queue page: requirements

Requirements follow FRAMEWORK.md section 2.1. Contracts, error codes, constants and the zero trust tables are defined once in SPEC.md and are not repeated here. Status: self-reviewed against SPEC.md, FRAMEWORK.md and the contracts at the start of the Part 7 build (D-83).

Part 7: Moderation with queue page.

Needs: Parts 1 to 6 (identity for moderator sessions, catalog, community and orders as owners)

When a service it calls is down: If an owner service is down when a moderator decides, moderation keeps the item open and returns E_UPSTREAM so the decision can be retried (F-MOD-03). If identity is down, queue and audit pages return E_UPSTREAM. Owner services keep held items and resend them every 60 seconds until moderation answers.

### F-MOD-01: Receive queue items   (Part 7)

- R1. WHEN an owning service posts a queue item THE system SHALL store a copy of the text it needs, the scores, the reason, the priority and the owner status, and return the item id.
- R2. WHEN the same owner, type and source id arrive again THE system SHALL return the existing item and change nothing.
- R3. IF the token belongs to catalog THEN THE system SHALL accept only source service catalog, and likewise for community and orders. IF the body names another source service, or a source type that the token's service does not own (listing for catalog, message and review for community, order for orders), THEN THE system SHALL return E_FORBIDDEN and store nothing.
- R4. WHEN a new item is stored THE system SHALL return 201, and WHEN the item already exists THE system SHALL return 200.

Out of scope: nothing beyond what the lines above state.

### F-MOD-02: Moderator queue   (Part 7)

- R1. WHEN a moderator asks for the queue THE system SHALL return open items, normal priority first, then low, oldest first, 20 per page.
- R2. WHEN a moderator opens an item THE system SHALL return the text copy, scores and reason.
- R3. IF the caller is not a moderator THEN THE system SHALL return E_FORBIDDEN, or E_UNAUTHENTICATED without a session, or E_UPSTREAM when identity does not answer.

Out of scope: nothing beyond what the lines above state.

### F-MOD-03: Decide an item   (Part 7)

- R1. WHEN a moderator approves an item THE system SHALL call the owner to set published, and WHEN the moderator rejects it THE system SHALL call the owner to set blocked.
- R2. WHEN the owner confirms THE system SHALL close the item, store the note (up to 500 characters) and write an audit entry in the same transaction.
- R3. IF the owner call fails THEN THE system SHALL keep the item open, write no closing audit entry and return E_UPSTREAM so the moderator can retry.
- R4. WHEN the item is already closed THE system SHALL return E_CONFLICT.
- R5. IF the owner answers with a body that fails its schema, or with another status than the one asked for, THEN THE system SHALL treat it as not confirmed (R3).

Out of scope: nothing beyond what the lines above state.

### F-MOD-04: Audit log   (Part 7)

- R1. WHEN a decision completes THE system SHALL append an entry with time, actor user id, actor name, action, item id, decision, note and outcome.
- R2. THE system SHALL let the moderation database role insert and read audit entries but not update or delete them.
- R3. WHEN a moderator asks for the audit log THE system SHALL return entries newest first, 20 per page.

Out of scope: nothing beyond what the lines above state.

### F-MOD-05: Moderation is not a gate for owners   (Part 7)

- R1. IF moderation is unreachable THEN THE owning service SHALL keep items held, and WHEN moderation returns THE owner SHALL resend them.
- R2. WHEN the same item is resent after recovery THE system SHALL create one queue item.

Out of scope: nothing beyond what the lines above state.

### F-WEB-10: Moderator queue page   (Part 7)

- R1. WHEN a moderator opens the queue THE system SHALL list open items with decision labels in words, priority, reason and the text as plain text.
- R2. WHEN a moderator decides THE system SHALL update the row at once, and IF the service rejects the change THE system SHALL restore the row and show an error.
- R3. IF a non-moderator opens the page THEN THE system SHALL show the forbidden page.

Out of scope: nothing beyond what the lines above state.

### NF-ST-04: Optimistic edits roll back   (Part 7)

- R1. WHEN a browser-side edit is rejected THE web service SHALL restore the previous value and announce the error.

Out of scope: nothing beyond what the lines above state.

### NF-ZT-11: UI checks are convenience only   (Part 7)

- R1. EVERY rule that the UI shows, such as a disabled Decide button, SHALL also be enforced by the service.

Out of scope: nothing beyond what the lines above state.
