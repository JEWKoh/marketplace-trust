# marketplace-trust

A demo online marketplace with a trust and safety layer: small machine learning models and a human review queue check listings, messages, reviews and orders.

**Status:** all nine parts are built, and the end-to-end proof ran green on GitHub (run 50920758763). Nothing is hosted, so you run it yourself ([docs/RUN-LOCALLY.md](docs/RUN-LOCALLY.md)). It is a demo that looks like a marketplace and is not one.

## Proof

Real screenshots of the running app from the end-to-end run, not edited. All 12 are in [docs/PROOF.md](docs/PROOF.md), and the steps are written in [SPEC.md section 23 (Proof script)](SPEC.md#23-proof-script).
![Step 1: browse the home page, a category and a search.](docs/proof/screenshots/01-browse-home-category-search.png)
Step 1: browse the home page, a category and a search.

![Step 6: moderator decisions and audit log.](docs/proof/screenshots/06-moderator-decisions-and-audit-log.png)
Step 6: moderator decisions and audit log.

## What it does

- Visitors browse, search, add to cart and check out with a fake payment step.
- Visitors review products and message sellers. Buyer, seller and moderator accounts exist.
- Five trust checks: an injection guard (listing text and messages), toxicity, spam, review sentiment and fraud scoring of orders.
- A moderator queue with an audit log of every decision.
- Fail safe: if trust or moderation is down, new content stays held and is not published.

## Built with

- Web: TypeScript, Next.js App Router
- Services: TypeScript, Express 5, Better Auth (identity)
- Trust: Python 3.12, FastAPI
- Tests: Vitest, pytest, Playwright with axe

## Quick start

```bash
pip install -r trust/requirements.txt
ADMIN_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/postgres scripts/run-local.sh up
scripts/run-local.sh down
```

Open http://127.0.0.1:3000. You need Node.js 24, Python 3.12, PostgreSQL 18, psql, openssl; macOS and Linux. More in [docs/RUN-LOCALLY.md](docs/RUN-LOCALLY.md).

## Honest limits

- The models are small and miss many injections and toxic comments: injection recall is 0.5667 on 116 test rows, toxicity recall is 0.2194 on 20000 test rows.
- The fraud model is trained on 200000 synthetic orders, so its numbers say nothing about real fraud, and it never blocks an order (its highest score is 0.3026, the block threshold is 0.9).
- Nothing is hosted and the injection guard protects no live language model. None is connected.
- All of them, with the sources of the numbers: [docs/LIMITATIONS.md](docs/LIMITATIONS.md).

## More

| Link | What is in it |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Diagram, services and ports |
| [docs/RUN-LOCALLY.md](docs/RUN-LOCALLY.md) | Run the demo on your machine |
| [docs/TESTING.md](docs/TESTING.md) | Test kinds and commands |
| [docs/LIMITATIONS.md](docs/LIMITATIONS.md) | All limitations |
| [docs/PROOF.md](docs/PROOF.md) | The 12 screenshots and the numbers |
| [docs/BUILD-PROCESS.md](docs/BUILD-PROCESS.md) | Owner setup and how it is built |
| [SPEC.md](SPEC.md) | The specification |
| [DECISIONS.md](DECISIONS.md) | Sources and decisions |
| [DATA.md](DATA.md) | Datasets and the synthetic fraud generator |
| [UIUX.md](UIUX.md) | Style and accessibility rules |
| [PROGRESS.md](PROGRESS.md) | Current state |

## Data licences and attribution

The UCI SMS Spam Collection, licensed CC BY 4.0, is used to train the spam model. See [NOTICE.md](NOTICE.md) for the attribution and [DATA.md](DATA.md) for the other datasets.

## Licence

MIT, see LICENSE.
