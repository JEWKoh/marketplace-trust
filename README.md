# marketplace-trust

A demo online marketplace with a trust and safety layer: small machine learning models and a human review queue check listings, messages, reviews and orders.

**Status:** the end-to-end tests passed on GitHub Actions ([run 50920758763](https://github.com/JEWKoh/marketplace-trust/actions/runs/50920758763)). Nothing is hosted, so you run it yourself.

![Step 1: browse the home page, a category and a search.](docs/proof/screenshots/01-browse-home-category-search.png)
Step 1: browse the home page, a category and a search.
![Step 6: moderator decisions and audit log.](docs/proof/screenshots/06-moderator-decisions-and-audit-log.png)
Step 6: moderator decisions and audit log.

## Contents

[About](#about) · [Features](#features) · [Tech stack](#tech-stack) · [Architecture](#architecture) · [Project structure](#project-structure) · [Getting started](#getting-started) · [Tests and proof](#tests-and-proof) · [Security](#security) · [Known limitations](#known-limitations) · [License](#license) · [Acknowledgements](#acknowledgements) · [Author](#author)

## About

It looks like a marketplace and is not one: orders are fake and nothing is shipped. The project shows how listings, messages, reviews and orders can be checked by five small models and a moderator queue, and how the services stay safe when a check is down.

## Features

- Browse, search, add to cart and check out with a fake payment step.
- Review products and message sellers, with buyer, seller and moderator accounts.
- Five trust checks: injection guard, toxicity, spam, review sentiment and order fraud scoring.
- A moderator queue with an audit log of every decision.
- Fail safe: if trust or moderation is down, new content stays held and is not published.

## Tech stack

- Web: Next.js 16.5.1, React 19.3.1, TypeScript 7.0.2, zod 4.6.7
- Server: Node.js 24, Express 5.3.0, Better Auth 1.7.30, pg 8.23.1; Python 3.12, FastAPI 0.168.0, scikit-learn 1.10.0
- Data: PostgreSQL 18, one schema and one role per service
- Tests: Vitest 5.1.2, pytest 9.2.0, Playwright 1.66.0 with @axe-core/playwright 4.14.1
- CI: GitHub Actions (ci.yml, e2e.yml, train.yml, datasets-check.yml)

## Architecture

```text
        +----------------+-----------------+-----------------+-----------------+  <- browser, web :3000
        v                v                 v                 v                 v
+---------------+ +--------------+ +----------------+ +-------------+ +------------------+
| identity :4001| | catalog :4002| | community :4003| | orders :4004| | moderation :4005 |
+---------------+ +--------------+ +----------------+ +-------------+ +------------------+
   catalog, community and orders call trust and moderation; moderation calls them back
                  +------------------------+
                  | trust :4006 (FastAPI)  |
                  +------------------------+
```

Seven services, each with its own schema and role in one PostgreSQL (trust has no database). Calls between services carry a bearer token for that pair. More: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Project structure

```text
web/                  Next.js pages (no database, no business rules)
identity/ catalog/ community/ orders/ moderation/   Express services (src/, tests/)
trust/                FastAPI service, models, training, red-team report
contracts/            Shared request and response schemas
db/ scripts/          db/setup.sql (schemas, roles), run-local.sh and the checks
tests/                Root unit, integration and Playwright tests
docs/                 Extra pages and docs/proof/ (metrics, screenshots)
```

## Getting started

Needs Node.js 24, Python 3.12, PostgreSQL 18 with `psql`, and `openssl`, on macOS or Linux. Then open http://127.0.0.1:3000. More in [docs/RUN-LOCALLY.md](docs/RUN-LOCALLY.md).

```bash
pip install -r trust/requirements.txt
ADMIN_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/postgres scripts/run-local.sh up
scripts/run-local.sh down    # stop, the database stays
scripts/run-local.sh reset   # stop and drop the database and roles
```

### Configuration

| Variable | Purpose | Default or source |
|---|---|---|
| `ADMIN_DATABASE_URL` | PostgreSQL admin login for `run-local.sh` | `postgres:postgres@127.0.0.1:5432` |
| `DATABASE_URL` | Each Node service's own database role | generated into `.local/run.env` |
| `TOKEN_<CALLER>_TO_<CALLEE>`, `BETTER_AUTH_SECRET`, `SEED_PASSWORD` | 21 bearer tokens (32+ characters), identity secret, demo password | generated, required |
| `HOST`, `WEB_ORIGIN`, `*_URL`, `MODEL_DIR` | Addresses of services and the models folder | `.env.example` |

## Tests and proof

| Kind | Command |
|---|---|
| Type check, unit, repository checks | `npm run typecheck`, `npm run test:unit`, `python -m pytest trust/tests`, `npm run check` |
| Integration (needs PostgreSQL) | `npm run test:integration` |
| End to end | `npx playwright test --config tests/e2e/playwright.config.ts --project=flows` or `--project=proof` |

The end-to-end run [50920758763](https://github.com/JEWKoh/marketplace-trust/actions/runs/50920758763) passed 38 flow tests and 17 proof tests. The screenshots above come from it, unedited. All 12 are in [docs/PROOF.md](docs/PROOF.md), the steps in [SPEC.md section 23](SPEC.md#23-proof-script) and the test commands in [docs/TESTING.md](docs/TESTING.md).

## Security

- Every request, service response and URL parameter is checked with zod (Pydantic in trust), and unknown fields are rejected. SQL uses placeholders only, and each database role reaches only its own schema.
- Internal calls need a bearer token for that caller and callee pair, compared in constant time. A service with a missing or short token does not start.
- Every Node service has rate limits and a 16384 byte body limit, listens on 127.0.0.1 and sends no CORS headers. Web checks `Origin`.
- `npm run check` scans the repository for secrets. `.env.example` holds placeholders only. More: [docs/SECURITY.md](docs/SECURITY.md).

## Known limitations

- The models are small and miss many injections and toxic comments: injection recall is 0.5667 on 116 test rows, toxicity recall is 0.2194 on 20000 test rows.
- The fraud model is trained on 200000 synthetic orders, so its numbers say nothing about real fraud. It never blocks an order: its highest score is 0.3026 and the block threshold is 0.9.
- Nothing is hosted, and the injection guard protects no live language model. No accessibility conformance is claimed, and error rates across groups were not measured. All of them: [docs/LIMITATIONS.md](docs/LIMITATIONS.md).

## License

MIT, see [LICENSE](LICENSE).

## Acknowledgements

- [UCI SMS Spam Collection](https://archive.ics.uci.edu/dataset/228/sms+spam+collection), CC BY 4.0, trains the spam model.
- [google/civil_comments](https://huggingface.co/datasets/google/civil_comments) (CC0 1.0) trains toxicity. [deepset/prompt-injections](https://huggingface.co/datasets/deepset/prompt-injections) (Apache 2.0) trains the injection guard.
- [fancyzhx/amazon_polarity](https://huggingface.co/datasets/fancyzhx/amazon_polarity) trains sentiment. Apache 2.0 is the uploader's claim, not checked against Amazon's terms. Fraud data is synthetic.
- Attribution and licence detail: [NOTICE.md](NOTICE.md) and [DATA.md](DATA.md).

## Author

Built by [JEWKoh](https://github.com/JEWKoh)
