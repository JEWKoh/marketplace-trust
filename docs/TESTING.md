# Tests

| Kind | Command | Where it runs |
|---|---|---|
| Type check | `npm run typecheck` (root and each package) | ci.yml |
| Unit tests | `npm run test:unit` (root and each package), `python -m pytest trust/tests` | ci.yml |
| Integration tests | `npm run test:integration` (each package, real PostgreSQL) | ci.yml |
| End-to-end tests | `npx playwright test --config tests/e2e/playwright.config.ts --project=flows` and `--project=proof` | e2e.yml only (Playwright runs in GitHub Actions) |

`npm run check` runs the document, contrast, boundary, licence, README, workflow and secret checks. The models are trained in train.yml.

The end-to-end run [50920758763](https://github.com/JEWKoh/marketplace-trust/actions/runs/50920758763) on `main` passed 38 flow tests and 17 proof tests. The Playwright command for each project is `npx playwright test --config tests/e2e/playwright.config.ts --project=flows` or `--project=proof`. Integration and end-to-end tests need PostgreSQL. The security rules and the tests that check them are in [SECURITY.md](SECURITY.md).

