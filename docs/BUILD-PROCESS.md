# Build process and owner setup

This page holds the material for the owner who builds the project with Kiro. To run the demo, see the README.

## Setup

The one-time setup steps for the owner are:

- [ ] Use Kiro Pro.
- [ ] Connect GitHub for this repository only.
- [ ] Set sandbox internet access to "Common dependencies".
- [ ] Import the code-review-and-quality skill in Kiro.
- [ ] Allow merge commits only in the repository settings.
- [ ] Protect `main` (pull request required, no force push).

The skill comes from https://github.com/addyosmani/agent-skills (`skills/code-review-and-quality/SKILL.md`). It is imported by hand and is not copied into this repository. Not verified: its licence file (MIT per secondary sources), and whether a skill imported for another repository is available in this one.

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

## How it is built

Built with Kiro and GitHub Actions from a written plan: [SPEC.md](../SPEC.md) (the specification), [DECISIONS.md](../DECISIONS.md) (sources and decisions), [DATA.md](../DATA.md) (datasets and the synthetic fraud generator), [UIUX.md](../UIUX.md) (style and accessibility rules) and [PROGRESS.md](../PROGRESS.md) (current state). The owner's setup steps and the document list are in [docs/BUILD-PROCESS.md](BUILD-PROCESS.md).

## Built with

- Web: TypeScript, Next.js App Router
- Services: TypeScript, Express 5, Better Auth (identity)
- Trust: Python 3.12, FastAPI
- Tests: Vitest, pytest, Playwright with axe

The exact versions are in the package files and in the README tech stack.

## More pages

The table that the README held before it was cut to the standard layout.

| Link | What is in it |
|---|---|
| [docs/ARCHITECTURE.md](ARCHITECTURE.md) | Diagram, services and ports |
| [docs/RUN-LOCALLY.md](RUN-LOCALLY.md) | Run the demo on your machine, and the configuration variables |
| [docs/TESTING.md](TESTING.md) | Test kinds and commands |
| [docs/LIMITATIONS.md](LIMITATIONS.md) | All limitations, and the data licences and attribution |
| [docs/PROOF.md](PROOF.md) | The 12 screenshots and the numbers |
| [docs/SECURITY.md](SECURITY.md) | Security rules and the tests that check them |
| [docs/BUILD-PROCESS.md](BUILD-PROCESS.md) | Owner setup and how it is built |
| [SPEC.md](../SPEC.md) | The specification |
| [DECISIONS.md](../DECISIONS.md) | Sources and decisions |
| [DATA.md](../DATA.md) | Datasets and the synthetic fraud generator |
| [UIUX.md](../UIUX.md) | Style and accessibility rules |
| [PROGRESS.md](../PROGRESS.md) | Current state |

