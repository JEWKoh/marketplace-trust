# NOTICE.md: attributions

Status: planning stage. No dataset has been downloaded, no model trained and no package installed in this repository yet. This notice lists what the project will use, so that attribution is in place before anything derived exists. Licences and sources were not all re-checked: see DATA.md and DECISIONS.md for each "Not verified:" item.

The project's own code and documents are under the MIT licence (see LICENSE).

## Datasets and derived model files

Models trained by the GitHub Actions training workflow are derived from the datasets below. Each model file and each `metrics.json` carries the dataset names in its `training` field. Datasets are downloaded at training time and are not committed.

| Dataset | Used for | Licence (claimed, Not verified) | Attribution |
|---|---|---|---|
| UCI SMS Spam Collection | Spam model | CC BY 4.0 | Almeida, T. and Hidalgo, J., SMS Spam Collection, UCI Machine Learning Repository, https://archive.ics.uci.edu/dataset/228/sms+spam+collection. The exact citation text on the UCI page is Not verified (page unreachable on 2026-12-20). The data is used unmodified apart from splitting and tokenising, and trained model coefficients are derived from it. |
| google/civil_comments (Civil Comments) | Toxicity model | CC0-1.0 | No attribution is required. Source: https://huggingface.co/datasets/google/civil_comments. The data comes from the Civil Comments platform and the Conversation AI project. Not verified. |
| fancyzhx/amazon_polarity | Sentiment model | Apache-2.0 per the uploader (a claim, not checked against Amazon's terms) | Source: https://huggingface.co/datasets/fancyzhx/amazon_polarity, built from Amazon product reviews. The card's citation of the dataset authors is Not verified. |
| deepset/prompt-injections | Injection model | Apache-2.0 | Source: https://huggingface.co/datasets/deepset/prompt-injections, published by deepset. Not verified. |
| Synthetic orders | Fraud model | not applicable | Produced by this repository's seeded generator. |

The SMS Spam Collection attribution also appears in README.md, as CC BY 4.0 requires.

## Packages

Package licences are audited by `scripts/licence-audit.mjs` against the allowed list in DECISIONS.md section 4. Packages under other licences are named exceptions (DECISIONS.md section 3):

- `caniuse-lite` (CC-BY-4.0) comes with Next.js. Browser support data by Alexis Deveria and contributors, from https://caniuse.com, licensed under CC BY 4.0. Not modified.
- `@img/sharp-libvips-*` and related `@img/sharp-*` packages (LGPL-3.0-or-later, optional dependencies of Next.js through `sharp`) may be present in the web lockfile. They are unmodified, not imported by project code, not distributed, and not run because image optimisation is turned off. The LGPL text is available at https://www.gnu.org/licenses/lgpl-3.0.html.
- `lightningcss`, `axe-core`, `@axe-core/playwright` and `certifi` (MPL-2.0) are used for tests or builds only and are unmodified. Source: their npm and PyPI project pages.
- `numpy`, `scipy` and `typing_extensions` carry licences beyond the allowed list (Zlib, a BSD text in metadata, PSF-2.0). They are permissive and unmodified.

## Names and images

All store names, seller names, product names and people in the seed data are fictional. Product pictures are original SVG drawings made for this project. No photos, stock images or logos of other companies are used.
