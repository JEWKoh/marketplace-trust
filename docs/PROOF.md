# Proof

Proof: see [Proof screenshots](#proof-screenshots) below and the training numbers in `docs/proof/metrics.json`.

The only demonstration is real output of this project's own CI: `metrics.json` from the training workflow, and Playwright screenshots of the real app (all services running together against a real PostgreSQL), uploaded as workflow artifacts and committed to `docs/proof/`. Captions say what the data was (for fraud: synthetic). A script (`scripts/check-readme-proof.mjs`) checks that every image and number this page, the README and docs/LIMITATIONS.md reference exists in a file in the repository. There are no mock-ups and no invented numbers.

The proof script has 12 numbered steps, each naming the services involved. It is written in [SPEC.md section 23 (Proof script)](../SPEC.md#23-proof-script). Step 9 shows the result of the real model, reported as it is, on synthetic data. The end-to-end workflow `.github/workflows/e2e.yml` ran green on GitHub (run 50920758763: 38 flow tests and 17 proof tests passed), and its screenshots are in `docs/proof/screenshots/`.

## Proof screenshots

Real output of e2e run 50920758763. Nothing was edited.

![Step 1: browse the home page, a category and a search.](proof/screenshots/01-browse-home-category-search.png)

Step 1: browse the home page, a category and a search.

![Step 2: sign in as the seeded buyer.](proof/screenshots/02-sign-in-seeded-buyer.png)

Step 2: sign in as the seeded buyer.

![Step 3: cart and demo checkout.](proof/screenshots/03-cart-and-demo-checkout.png)

Step 3: cart and demo checkout.

![Step 4: write a review with five stars and negative text.](proof/screenshots/04-review-five-stars-negative-text.png)

Step 4: write a review with five stars and negative text.

![Step 5: The 5 star review with negative text is in the queue at low priority.](proof/screenshots/05-review-published-low-priority-queue.png)

Step 5: The 5 star review with negative text is in the queue at low priority.

![Step 6: moderator decisions and audit log.](proof/screenshots/06-moderator-decisions-and-audit-log.png)

Step 6: moderator decisions and audit log.

![Step 7: The injection guard held the message.](proof/screenshots/07-message-injection-guard.png)

Step 7: The injection guard held the message.

![Step 8: The spam listing was held and the buyer could not see it (Status: Not published).](proof/screenshots/08-spam-listing-held.png)

Step 8: The spam listing was held and the buyer could not see it (Status: Not published).

![Step 9: The synthetic fraud model did not hold the order (Status: Confirmed). The data is synthetic.](proof/screenshots/09-fraud-order-synthetic-result.png)

Step 9: The synthetic fraud model did not hold the order (Status: Confirmed). The data is synthetic.

![Step 10: With trust stopped, the new listing was held.](proof/screenshots/10-trust-stopped-listing-held.png)

Step 10: With trust stopped, the new listing was held.

![Step 11: an internal call without a token returns 401.](proof/screenshots/11-internal-call-without-token-401.png)

Step 11: an internal call without a token returns 401.

![Step 12: axe checks on all pages at three widths.](proof/screenshots/12-axe-all-pages-three-widths.png)

Step 12: axe checks on all pages at three widths.
