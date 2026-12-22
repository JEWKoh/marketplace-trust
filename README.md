# marketplace-trust

**Status: early build. Code exists, and the end-to-end workflow has run once (see Proof screenshots).** Services, a web app, training code and workflows are in the repository. The end-to-end workflow `e2e.yml` ran once, and its screenshots are below. This line and the proof section below change only when they become false.

## What this project is

A demo online marketplace that looks and behaves like a real one but is not one. Visitors can browse, search, view products and seller profiles, add to cart, check out with a fake payment step, read and write reviews, message sellers, and sign in as buyer, seller or moderator. It is built as seven small services. Its trust and safety layer uses simple classic machine learning models and a human review queue:

- an injection guard for listing descriptions and messages,
- moderation (toxicity) and spam detection,
- sentiment analysis of product reviews,
- fraud scoring of orders,
- a moderator queue with an audit log.

Everything is built and tested in Kiro and GitHub Actions. Nothing is hosted. There is no cloud account, no paid service, no language model and no API key.

## Proof

Proof: see [Proof screenshots](#proof-screenshots) below and the training numbers in `docs/proof/metrics.json`.

The only demonstration is real output of this project's own CI: `metrics.json` from the training workflow, and Playwright screenshots of the real app (all services running together against a real PostgreSQL), uploaded as workflow artifacts and committed to `docs/proof/`. Captions say what the data was (for fraud: synthetic). A script (`scripts/check-readme-proof.mjs`) checks that every image and number this README references exists in a file in the repository. There are no mock-ups and no invented numbers.

The proof script has 12 numbered steps, each naming the services involved. It is written in [SPEC.md section 23 (Proof script)](SPEC.md#23-proof-script). Step 9 shows the result of the real model, reported as it is, on synthetic data. The end-to-end workflow `.github/workflows/e2e.yml` ran green on GitHub (run 50920758763: 38 flow tests and 17 proof tests passed), and its screenshots are in `docs/proof/screenshots/`.

## Proof screenshots

Real output of e2e run 50920758763. Nothing was edited.

![Step 1: browse the home page, a category and a search.](docs/proof/screenshots/01-browse-home-category-search.png)

Step 1: browse the home page, a category and a search.

![Step 2: sign in as the seeded buyer.](docs/proof/screenshots/02-sign-in-seeded-buyer.png)

Step 2: sign in as the seeded buyer.

![Step 3: cart and demo checkout.](docs/proof/screenshots/03-cart-and-demo-checkout.png)

Step 3: cart and demo checkout.

![Step 4: write a review with five stars and negative text.](docs/proof/screenshots/04-review-five-stars-negative-text.png)

Step 4: write a review with five stars and negative text.

![Step 5: The 5 star review with negative text is in the queue at low priority.](docs/proof/screenshots/05-review-published-low-priority-queue.png)

Step 5: The 5 star review with negative text is in the queue at low priority.

![Step 6: moderator decisions and audit log.](docs/proof/screenshots/06-moderator-decisions-and-audit-log.png)

Step 6: moderator decisions and audit log.

![Step 7: The injection guard held the message.](docs/proof/screenshots/07-message-injection-guard.png)

Step 7: The injection guard held the message.

![Step 8: The spam listing was held and the buyer could not see it (Status: Not published).](docs/proof/screenshots/08-spam-listing-held.png)

Step 8: The spam listing was held and the buyer could not see it (Status: Not published).

![Step 9: The synthetic fraud model did not hold the order (Status: Confirmed). The data is synthetic.](docs/proof/screenshots/09-fraud-order-synthetic-result.png)

Step 9: The synthetic fraud model did not hold the order (Status: Confirmed). The data is synthetic.

![Step 10: With trust stopped, the new listing was held.](docs/proof/screenshots/10-trust-stopped-listing-held.png)

Step 10: With trust stopped, the new listing was held.

![Step 11: an internal call without a token returns 401.](docs/proof/screenshots/11-internal-call-without-token-401.png)

Step 11: an internal call without a token returns 401.

![Step 12: axe checks on all pages at three widths.](docs/proof/screenshots/12-axe-all-pages-three-widths.png)

Step 12: axe checks on all pages at three widths.

## Limitations

- This is a demo that looks like a marketplace but is not one. Orders are fake and nothing is shipped.
- There are no payments. The checkout never asks for card data.
- Real photos were not used. Product pictures are 12 original SVG drawings, and a seller picks one of them.
- The models are small classic models (TF-IDF with logistic regression for text, and a small decision tree on seven numbers for fraud).
- The injection guard protects no live language model. None is connected. It is built and tested, and it protects nothing live.
- The sentiment model is binary with no neutral class, so 3-star reviews are not represented. It was trained on Amazon reviews from 2013 and earlier, so it may transfer poorly to other products and newer wording. A "mixed" label only means the probability is near 0.5. A wrong sentiment label never hides a review by itself.
- Seven small services is more than a project this size needs. It was chosen to show the design.
- Moderation and spam data come from other domains (online comments and SMS messages) and may transfer poorly to marketplace text.
- The injection dataset is small and narrow.
- The injection model misses many injections: on the 116 test rows its recall is 0.5667 (precision 1.0), so about 43 percent of injections are missed, and its F1 0.7234 beats the trivial baseline F1 0.6818 by only about 0.04. The toxicity model has recall 0.2194 (precision 0.8715), so about 78 percent of toxic comments in the 20000 test rows are missed. Numbers come from `docs/proof/metrics.json`. The red-team report `trust/redteam/report.md` lists the missed injection cases.
- The fraud model is a decision tree of depth 6 trained on 200000 synthetic orders (D-93, D-94). At the stored threshold 0.1 on the 40000 test rows, which hold 1219 fraud orders, its total cost is 60205, against 60950 for holding nothing and 193905 for holding everything, so it still beats holding nothing, by 745 units (1.2 percent). It misses 1132 frauds (recall 0.0714, about 93 percent missed) and holds 721 genuine orders (precision 0.1077). The 2 percent label noise still limits what any model can reach. The data was enlarged from 20000 orders because the old test split had too few fraud orders (123) to judge the model. Numbers come from `docs/proof/metrics.json`.
- The fraud model never blocks an order. Its scores are leaf frequencies (the highest is 0.3026) and no leaf reaches the block threshold 0.9, so the service only allows or flags. The threshold was not lowered. Tests of the block path use a model built in a temporary folder.
- The fraud data is synthetic. Fraud metrics measure how well a model recovers the rules that the generator itself defined, and say nothing about real fraud. The numbers are for this demo only.
- Error rates across groups were not measured.
- Nothing is hosted. There is no public site and no demo link.
- No accessibility conformance is claimed. The target is WCAG 2.2 AA with automated checks, and automated checks do not prove conformance.
- Dataset pages were checked by search on 2026-12-21, not downloaded. Facts that were not checked are marked "Not verified:" in DECISIONS.md and DATA.md.

## Data licences and attribution

- UCI SMS Spam Collection, licensed CC BY 4.0, is used to train the spam model. Source: https://archive.ics.uci.edu/dataset/228/sms+spam+collection. See NOTICE.md for the attribution.
- The other datasets and their licences are in DATA.md and NOTICE.md. Licences were read from search results of their pages on 2026-12-21 (not downloaded) and are re-checked by the first task of the trust Part (K-5.2.1). The Hugging Face copy of the SMS data lists its licence as unknown, so UCI is the source (D-48).

## Services and ports

| Service | Port | What it does |
|---|---|---|
| web | 3000 | Pages (Next.js). No database, no business rules. |
| identity | 4001 | Accounts, sessions, roles (Express, Better Auth) |
| catalog | 4002 | Listings, categories, built-in pictures |
| community | 4003 | Messages about a listing, product reviews with sentiment |
| orders | 4004 | Fake orders |
| moderation | 4005 | Moderator queue, decisions, audit log |
| trust | 4006 | Scores text and orders with JSON models (Python, FastAPI) |

All services listen on 127.0.0.1 only. One PostgreSQL server holds one schema per service. Details: SPEC.md.

## Documents

| File | Content |
|---|---|
| FRAMEWORK.md | The delivery framework (copied unchanged, project-independent) |
| SPEC.md | Master specification: Parts (one per feature service), services, contracts, zero trust, data, models, tests, reviews, agent rules, traceability |
| `.kiro/specs/part-<N>-<service>/` | Requirements, design and tasks for each of the 9 Parts (platform, identity, catalog, orders, trust, community, moderation, fraud, proof) |
| UIUX.md | Visual style, components, pages and accessibility rules |
| DECISIONS.md | Sources, package decisions, licence exceptions and decision records |
| DATA.md | Datasets, sampling and the synthetic fraud generator |
| NOTICE.md | Attributions |
| PROGRESS.md | Current state (25 lines or fewer) |

## Setup

Nothing can be run yet. The one-time setup steps for the owner are:

- [ ] Use Kiro Pro.
- [ ] Connect GitHub for this repository only.
- [ ] Set sandbox internet access to "Common dependencies".
- [ ] Import the code-review-and-quality skill in Kiro.
- [ ] Allow merge commits only in the repository settings.
- [ ] Protect `main` (pull request required, no force push).

The skill comes from https://github.com/addyosmani/agent-skills (`skills/code-review-and-quality/SKILL.md`). It is imported by hand and is not copied into this repository. Not verified: its licence file (MIT per secondary sources), and whether a skill imported for another repository is available in this one.

Build and run commands will be added here when the first batch (K-1.1.1) exists. Until then they would describe something that does not exist. Planned shape: generate the tokens listed in SPEC.md section 6.3 into a local `.env` (never committed), start PostgreSQL, run the migrations and seeds with `SEED_PASSWORD` set in the environment, then start the seven services.

## Licence

MIT, see LICENSE.
