# marketplace-trust

A demo online marketplace with a trust and safety layer: small machine learning models and a human review queue check listings, messages, reviews and orders.

**Status:** all nine parts are built, and the end-to-end proof ran green on GitHub (run 50920758763). Nothing is hosted, so you run it yourself (see "Run it locally"). It is a demo that looks like a marketplace and is not one.

## Proof

Real screenshots of the running app from the end-to-end run, not edited. All 12 are in [docs/PROOF.md](docs/PROOF.md), and the steps are written in [SPEC.md section 23 (Proof script)](SPEC.md#23-proof-script).

![Step 1: browse the home page, a category and a search.](docs/proof/screenshots/01-browse-home-category-search.png)

Step 1: browse the home page, a category and a search.

![Step 6: moderator decisions and audit log.](docs/proof/screenshots/06-moderator-decisions-and-audit-log.png)

Step 6: moderator decisions and audit log.

![Step 8: The spam listing was held and the buyer could not see it (Status: Not published).](docs/proof/screenshots/08-spam-listing-held.png)

Step 8: The spam listing was held and the buyer could not see it (Status: Not published).

## What it does

- Visitors browse, search, add to cart, check out with a fake payment step, review products and message sellers. Buyer, seller and moderator accounts exist.
- Five trust checks: an injection guard (listing text and messages), toxicity, spam, review sentiment and fraud scoring of orders.
- A moderator queue with an audit log of every decision.
- Fail safe: if trust or moderation is down, new content stays held and is not published.

## Architecture

```text
browser -> web (3000) -> identity, catalog, community, orders, moderation
catalog, community, orders -> trust (4006) scores, moderation (4005) holds and decides
community, orders -> catalog, and every service -> identity (who is calling)
moderation -> catalog, community, orders (publish or hide after a decision)
each Node service -> its own schema in one PostgreSQL, with its own role
```

| Service | Port | What it does |
|---|---|---|
| web | 3000 | Pages (Next.js). No database, no business rules. |
| identity | 4001 | Accounts, sessions, roles (Express, Better Auth) |
| catalog | 4002 | Listings, categories, built-in pictures |
| community | 4003 | Messages about a listing, product reviews with sentiment |
| orders | 4004 | Fake orders |
| moderation | 4005 | Moderator queue, decisions, audit log |
| trust | 4006 | Scores text and orders with JSON models (Python, FastAPI) |

Seven services, one PostgreSQL with a schema and a role per service, and a bearer token for each caller and callee pair. Everything listens on 127.0.0.1 only. Details: [SPEC.md](SPEC.md).

## Run it locally

You need Node.js 24, Python 3.12, PostgreSQL 18 with the `psql` client, and `openssl`. It works on macOS and Linux and is not tested on Windows. The first start installs and builds each package, which takes a few minutes.

```bash
pip install -r trust/requirements.txt
ADMIN_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/postgres scripts/run-local.sh up
```

Change the URL to your own PostgreSQL admin login. Then open http://127.0.0.1:3000 and sign in as `buyer1@example.test`, `seller1@example.test` or `moderator1@example.test`. The password is `SEED_PASSWORD` in `.local/run.env`, which the script generates and git ignores. All data is demo data.

```bash
scripts/run-local.sh down    # stop everything, the database stays
scripts/run-local.sh reset   # stop everything and drop the database and the service roles
```

## Tests

| Kind | Command | Where it runs |
|---|---|---|
| Type check | `npm run typecheck` (root and each package) | ci.yml |
| Unit tests | `npm run test:unit` (root and each package), `python -m pytest trust/tests` | ci.yml |
| Integration tests | `npm run test:integration` (each package, real PostgreSQL) | ci.yml |
| End-to-end tests | `npx playwright test --config tests/e2e/playwright.config.ts --project=flows` and `--project=proof` | e2e.yml only (Playwright runs in GitHub Actions) |

`npm run check` runs the document, contrast, boundary, licence, README, workflow and secret checks. The models are trained in train.yml.

## Known limitations

- The models are small and miss many injections and toxic comments: injection recall is 0.5667 on 116 test rows, toxicity recall is 0.2194 on 20000 test rows.
- The fraud model is trained on 200000 synthetic orders, so its numbers say nothing about real fraud, and it never blocks an order (its highest score is 0.3026, the block threshold is 0.9).
- The injection guard protects no live language model. None is connected.
- Nothing is hosted. There is no public site and no demo link.
- No accessibility conformance is claimed. The target is WCAG 2.2 AA with automated checks only.

All of them, with the sources of the numbers: [docs/LIMITATIONS.md](docs/LIMITATIONS.md).

## Data licences and attribution

- UCI SMS Spam Collection, licensed CC BY 4.0, is used to train the spam model. Source: https://archive.ics.uci.edu/dataset/228/sms+spam+collection. See NOTICE.md for the attribution.
- The other datasets and their licences are in DATA.md and NOTICE.md. Licences were read from search results of their pages on 2026-12-21 (not downloaded) and are re-checked by the first task of the trust Part (K-5.2.1). The Hugging Face copy of the SMS data lists its licence as unknown, so UCI is the source (D-48).

## How it is built

Built with Kiro and GitHub Actions from a written plan: [SPEC.md](SPEC.md) (the specification), [DECISIONS.md](DECISIONS.md) (sources and decisions), [DATA.md](DATA.md) (datasets and the synthetic fraud generator), [UIUX.md](UIUX.md) (style and accessibility rules) and [PROGRESS.md](PROGRESS.md) (current state). The owner's setup steps and the document list are in [docs/BUILD-PROCESS.md](docs/BUILD-PROCESS.md).

## Licence

MIT, see LICENSE.
