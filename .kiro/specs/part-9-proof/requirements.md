# Part 9: Proof: requirements

Requirements follow FRAMEWORK.md section 2.1. Contracts, error codes, constants and the zero trust tables are defined once in SPEC.md and are not repeated here. Status: planning only, nothing is built.

Part 9: Proof.

Needs: Parts 1 to 8

When a service it calls is down: If a service is down in a flow, the flow is a fail-safe step in the proof script (section 23), not a hidden failure. A failed flow fails the workflow.

### NF-A11Y-05: Automated axe checks   (Part 9)

- R1. EVERY page SHALL pass automated axe checks in GitHub Actions, and no compliance claim SHALL be made.

Out of scope: nothing beyond what the lines above state.

### NF-DOC-04: Proof artifacts   (Part 9)

- R1. THE e2e workflow SHALL take Playwright screenshots of the home page, a product page, an order confirmation and the moderator queue, and upload them and the training artifacts without committing anything.
- R2. EVERY caption in the README SHALL say what the data was, and a fraud figure SHALL be captioned synthetic.

Out of scope: nothing beyond what the lines above state.

### NF-TST-04: End-to-end flows   (Part 9)

- R1. PLAYWRIGHT SHALL run the flows listed in SPEC.md against all services and a real PostgreSQL in GitHub Actions with no mocked APIs.

Out of scope: nothing beyond what the lines above state.

### NF-DOC-05: Proof script is followed   (Part 9)

- R1. THE Playwright run SHALL follow the 12 steps of the proof script in SPEC.md section 23 in order and SHALL take one screenshot named for each step, and the README SHALL link the proof script.

Out of scope: nothing beyond what the lines above state.
