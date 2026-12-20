# Moderation: requirements

Requirements follow FRAMEWORK.md section 2.1. Contracts, error codes, constants and the zero trust tables are defined once in SPEC.md and are not repeated here. Status: planning only, nothing is built.

### F-MOD-01: Receive queue items   (Part 4)

- R1. WHEN an owning service posts a queue item THE system SHALL store a copy of the text it needs, the scores, the reason, the priority and the owner status, and return the item id.
- R2. WHEN the same owner, type and source id arrive again THE system SHALL return the existing item and change nothing.
- R3. IF the token belongs to catalog THEN THE system SHALL accept only source service catalog, and likewise for community and orders.

Out of scope: nothing beyond what the lines above state.

### F-MOD-02: Moderator queue   (Part 4)

- R1. WHEN a moderator asks for the queue THE system SHALL return open items, normal priority first, then low, oldest first, 20 per page.
- R2. WHEN a moderator opens an item THE system SHALL return the text copy, scores and reason.
- R3. IF the caller is not a moderator THEN THE system SHALL return E_FORBIDDEN, or E_UNAUTHENTICATED without a session.

Out of scope: nothing beyond what the lines above state.

### F-MOD-03: Decide an item   (Part 4)

- R1. WHEN a moderator approves an item THE system SHALL call the owner to set published, and WHEN the moderator rejects it THE system SHALL call the owner to set blocked.
- R2. WHEN the owner confirms THE system SHALL close the item, store the note (up to 500 characters) and write an audit entry in the same transaction.
- R3. IF the owner call fails THEN THE system SHALL keep the item open, write no closing audit entry and return E_UPSTREAM so the moderator can retry.
- R4. WHEN the item is already closed THE system SHALL return E_CONFLICT.

Out of scope: nothing beyond what the lines above state.

### F-MOD-04: Audit log   (Part 4)

- R1. WHEN a decision completes THE system SHALL append an entry with time, actor user id, actor name, action, item id, decision, note and outcome.
- R2. THE system SHALL let the moderation database role insert and read audit entries but not update or delete them.
- R3. WHEN a moderator asks for the audit log THE system SHALL return entries newest first, 20 per page.

Out of scope: nothing beyond what the lines above state.

### F-MOD-05: Moderation is not a gate for owners   (Part 4)

- R1. IF moderation is unreachable THEN THE owning service SHALL keep items held, and WHEN moderation returns THE owner SHALL resend them.
- R2. WHEN the same item is resent after recovery THE system SHALL create one queue item.

Out of scope: nothing beyond what the lines above state.
