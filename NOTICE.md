# NOTICE.md: attributions

Status: all nine Parts are built. The datasets were downloaded and the models trained by the `train.yml` workflow (run 50689413188 for the four text models; the fraud model is trained by the same workflow, see DECISIONS.md D-106), and the end-to-end run 50920758763 passed. This notice lists what the project uses. Licences and row counts were read from search results of the dataset pages on 2026-12-21 (not downloads). See DATA.md and DECISIONS.md for each "Not verified:" item.

The project's own code and documents are under the MIT licence (see LICENSE).

## Datasets and derived model files

Models trained by the GitHub Actions training workflow are derived from the datasets below. Each model file and each `metrics.json` carries the dataset names in its `training` field. Datasets are downloaded at training time and are not committed.

| Dataset | Used for | Licence (checked 2026-12-21 by search, not a download) | Attribution |
|---|---|---|---|
| UCI SMS Spam Collection | Spam model | CC BY 4.0 | Almeida, T. and Hidalgo, J., SMS Spam Collection, UCI Machine Learning Repository, https://archive.ics.uci.edu/dataset/228/sms+spam+collection. Citation: Almeida, T. and Hidalgo, J. (2011), DOI 10.24432/C5CC84. UCI states CC BY 4.0 provided the appropriate credit is given. The Hugging Face copy lists the licence as unknown, so the UCI page is the source (D-48). The data is used unmodified apart from splitting and tokenising, and trained model coefficients are derived from it. |
| google/civil_comments (Civil Comments) | Toxicity model | cc0-1.0 | No attribution is required. The card says "This dataset is released under CC0, as is the underlying comment text". Source: https://huggingface.co/datasets/google/civil_comments. The origin of the data (Civil Comments platform, Conversation AI project) is Not verified. |
| fancyzhx/amazon_polarity | Sentiment model | Apache License 2.0 per the card (the uploader's claim, not checked against Amazon's terms) | Source: https://huggingface.co/datasets/fancyzhx/amazon_polarity, constructed by Xiang Zhang from Amazon reviews. The card has no statement on Amazon's terms. The card's citation text is Not verified. |
| deepset/prompt-injections | Injection model | apache-2.0 | Source: https://huggingface.co/datasets/deepset/prompt-injections, published by deepset. The card text is nearly empty, so any further attribution wording is Not verified. |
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
