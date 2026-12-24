# DATA.md: datasets, sampling and synthetic data

Status: all nine Parts are built and the dataset gate passed (see the record below). The datasets were downloaded and the models trained by the `train.yml` workflow (run 50689413188 for the four text models; the fraud model is trained by the same workflow, see DECISIONS.md D-106), and the end-to-end run 50920758763 passed. This file records what the training workflow uses and what is known about each source.

Important: on 2026-12-20 the authoring sandbox could not reach huggingface.co or archive.ics.uci.edu (HTTP 403 from the sandbox proxy). On 2026-12-21 the owner's assistant looked at each of the four dataset pages by web search. Facts taken from those search results are marked "Checked 2026-12-21 by the owner's assistant (web search result of the page, not a download)" with the URL. They are not downloads, and no file was opened. Every other statement about these sources stays "Not verified:". The first task of the trust Part (K-5.2.1, batch 5.2 in `.kiro/specs/part-5-trust/tasks.md`) re-checks each page from a GitHub Actions runner and stops the work if a licence or a row count differs from this file. Exact files and checksums stay Not verified until a training run has seen them.

Dataset gate record (K-5.2.1): on 2026-12-21, after pull requests #7 and #8 were merged, the owner ran the `datasets-check` workflow (`.github/workflows/datasets-check.yml`) by hand from the Actions tab on `main`. Its output was: deepset/prompt-injections ok, fancyzhx/amazon_polarity ok, google/civil_comments ok, uci/228 ok, and the line "Every claim in DATA.md matches". This result was supplied by the owner. It was not re-run and not seen in the authoring sandbox, which still cannot reach huggingface.co or archive.ics.uci.edu. It covers the licence and row-count claims of section 1 only. Checksums, exact files and labels stay Not verified.

Datasets are downloaded by the training workflow in GitHub Actions into a runner temporary folder. They are never committed, unless a file is tiny and clearly licensed (none is planned). Models derived from a dataset carry its attribution in NOTICE.md. File checksums are recorded here by K-5.2.1 once the files have been seen. Not verified: every checksum (none exists yet).

## 1. Summary

| Model | Dataset | Licence (claimed) | Rows (claimed) | Used | Sampling |
|---|---|---|---|---|---|
| Injection | deepset/prompt-injections (Hugging Face) | apache-2.0 (checked 2026-12-21, see 2) | 546 train, 116 test (card metadata) | all rows, official split | none |
| Sentiment | fancyzhx/amazon_polarity (Hugging Face) | Apache License 2.0 per the card (uploader's claim, see 3) | 1,800,000 training and 200,000 test samples per class, about 1.15 GB | 100,000 train, 20,000 test | fixed seed 42, stratified by label |
| Moderation | google/civil_comments (Hugging Face) | cc0-1.0 (checked 2026-12-21, see 4) | 1,804,874 train, 97,320 validation, 97,320 test, download about 422 MB in metadata | 100,000 train, 20,000 test | fixed seed 42 |
| Spam | UCI SMS Spam Collection | CC BY 4.0 per UCI (the Hugging Face copy says unknown, see 5) | 5,574 English messages | all rows | 80/20 stratified split, seed 42 |
| Fraud | synthetic orders from the repository's generator | not applicable (own code) | 200,000 orders (D-94, was 20,000) | all rows | split 60/20/20 stratified, seed 42 |

Rows and sizes in the table come from the 2026-12-21 search results (see each section for the exact wording). Anything not stated there is Not verified. The training sample sizes are decisions (D-16), not facts about the sources.

## 2. Prompt injection: deepset/prompt-injections

- Source: https://huggingface.co/datasets/deepset/prompt-injections. Checked 2026-12-21 by the owner's assistant (web search result of the page, not a download).
- Licence: apache-2.0 in the page metadata. Checked 2026-12-21 by the owner's assistant (web search result of the page, not a download).
- Rows: the card metadata lists 546 train and 116 test rows, in train and test data files (Parquet, under 1K rows). The card text is nearly empty. Checked 2026-12-21 by the owner's assistant (web search result of the page, not a download).
- Exact file used: to be recorded by K-5.2.1 (expected: the Parquet files of the default configuration). Not verified.
- Limits to state in the README: small and narrow in style. Languages and the exact meaning of the label are Not verified. The detector will miss bypasses that look different from this data, and the self-written red-team list (F-TRU-11) reports honestly what was missed.
- Use: listing descriptions and messages are untrusted text that a future AI assistant might read. No language model is connected, so the guard is built and tested but protects nothing live.

## 3. Sentiment: fancyzhx/amazon_polarity

- Source: https://huggingface.co/datasets/fancyzhx/amazon_polarity. Checked 2026-12-21 by the owner's assistant (web search result of the page, not a download).
- Licence: the card says Apache License 2.0. Checked 2026-12-21 by the owner's assistant (web search result of the page, not a download). It is the uploader's claim. The card says the dataset was constructed by Xiang Zhang from Amazon reviews (reviews of 2013 and earlier), and it has no statement on Amazon's terms. Not verified: whether Amazon's own terms of use allow this use of the underlying reviews. The risk stays as recorded in D-16.
- Size: 1,800,000 training and 200,000 test samples per class, about 1.15 GB. Checked 2026-12-21 by the owner's assistant (web search result of the page, not a download).
- Labels: score 1 and 2 are negative, 4 and 5 are positive, 3 is ignored ({C}). So there is no neutral class and 3-star reviews are not represented. The model gives positive or negative with a probability. A "mixed" word is shown when the probability is between 0.4 and 0.6 inclusive, which is a display band and not a learned class.
- Sample: 100,000 train and 20,000 test rows, seed 42, stratified by label, balanced classes as in the source.
- Gate (K-5.2.1): the page is re-checked from a GitHub Actions runner. If the licence on the card is not Apache-2.0, or the risk is judged too high, the fallback is a small self-written review set labelled by me and described honestly. The fallback would be written to this file and DECISIONS.md D-16 before any model is trained.
- Not used: SST-2 (its licence is unknown or conflicting between sources) and IMDB (no specific licence).
- Known transfer risk: the model was trained on Amazon reviews from 2013 and earlier, so it may transfer poorly to other products and newer wording.

## 4. Moderation: Civil Comments (google/civil_comments)

- Source: https://huggingface.co/datasets/google/civil_comments. Checked 2026-12-21 by the owner's assistant (web search result of the page, not a download).
- Licence: card metadata license cc0-1.0, and the card text says "This dataset is released under CC0, as is the underlying comment text". Checked 2026-12-21 by the owner's assistant (web search result of the page, not a download).
- Rows: train 1,804,874, validation 97,320, test 97,320. Download size about 422 MB in the metadata (the card text elsewhere says 414.95 MB). Checked 2026-12-21 by the owner's assistant (web search result of the page, not a download).
- Labels: the toxicity labels are float fractions (Checked 2026-12-21 by the owner's assistant (web search result of the page, not a download)). Threshold used (decision already made, D-16): a comment is toxic when its toxicity value is 0.5 or more. Reason: 0.5 means a majority of raters marked it toxic, and it is the common convention for this data. Not verified: how the sub-labels relate. Only the toxicity value is used.
- Sample: 100,000 train and 20,000 test rows, seed 42. Toxic comments are a small share of the data, so recall and F1 are reported next to the baseline of always predicting "not toxic".
- Known transfer risk: online comments are not marketplace messages, so the model may transfer poorly.

## 5. Spam: UCI SMS Spam Collection

- Source: https://archive.ics.uci.edu/dataset/228/sms+spam+collection. Checked 2026-12-21 by the owner's assistant (web search result of the page, not a download).
- Licence: UCI states CC BY 4.0 "provided the appropriate credit is given". Checked 2026-12-21 by the owner's assistant (web search result of the page, not a download). Attribution is required and is in NOTICE.md and the README.
- Conflict: the Hugging Face copy (sms_spam) lists the licence as unknown. The UCI page is used as the source and for attribution, and the Hugging Face copy is not downloaded. Settled by the priority in FRAMEWORK.md section 6 (security first), recorded in DECISIONS.md D-48.
- Rows: 5,574 English messages tagged ham or spam (the Hugging Face copy and the UCI description agree). Checked 2026-12-21 by the owner's assistant (web search result of the page, not a download).
- Citation: Almeida, T. and Hidalgo, J. (2011), DOI 10.24432/C5CC84. Checked 2026-12-21 by the owner's assistant (web search result of the page, not a download).
- Use: an approximation of marketplace message spam. SMS texts are short and from a different domain, so transfer may be poor.
- Split: 80/20 stratified, seed 42.

## 6. Fraud: synthetic orders

There is no real fraud dataset. The Kaggle ULB credit card data is under the Database Contents License v1.0 and needs a login, so it is not used (D-07). The generator is written in this repository (`trust/training/synthetic_orders.py`, batch 6.1) and is seeded.

The README states: fraud metrics measure how well a model recovers rules that the generator itself defined, and say nothing about real fraud.

### 6.1 Documented generator rules (to be matched by the code and checked by a test, F-TRU-12)

Output: 200,000 orders with seed 42, identical bytes for the same seed (D-94 raised this from 20,000; the CSV is about 4.2 MB, so it is generated in memory in the training run and is not committed, as the other datasets are). Fraud rate 3 percent. Label noise 2 percent: after labelling, 2 percent of all labels are flipped at random, half from fraud to genuine and half from genuine to fraud, so the fraud rate stays at 3 percent (D-89).

Features and how they are drawn:

| Feature | Draw |
|---|---|
| `order_total_cents` | log-normal, median 3500, capped at 1,000,000 |
| `item_count` | 1 to 10, geometric-like (most orders have 1 or 2) |
| `max_quantity` | 1 to 10, mostly 1 |
| `account_age_days` | exponential, mean 120 days |
| `orders_last_24h` | Poisson, mean 0.3 |
| `hour_utc` | uniform 0 to 23 |
| `country_changed` | 1 with probability 0.05, else 0 |

Fraud rule: the fraud probability is the logistic function of a score. The score starts from a base value that is calibrated so that the overall fraud rate is 3 percent, and adds:

| Condition | Added to the score |
|---|---|
| `account_age_days` below 7 | 1.6 |
| `orders_last_24h` of 3 or more | 1.4 |
| `order_total_cents` of 50,000 or more | 1.2 |
| `country_changed` is 1 | 1.1 |
| `hour_utc` from 0 to 5 | 0.9 |
| `max_quantity` of 5 or more | 0.8 |

Then each order is labelled fraud with that probability, and 2 percent of the labels are flipped as described above. These numbers are the documented rules. A change to the generator needs a change here in the same commit.

## 7. What the models do not show

- Error rates across groups were not measured.
- Metrics on the held-out test sets describe these datasets only. They are quoted in the README only from `metrics.json`, which the training workflow produces.
- A model that does not beat its trivial baseline is reported as a negative result.

## 8. File checksums

The training workflow checks every downloaded file against a line of this form, and stops if a line is missing or the hash differs (it never skips the check):

`- checksum <local file name>: sha256 <64 hex digits>`

- checksum deepset-prompt-injections-train-0000.parquet: sha256 2e10bc7ab30f542c97e4e83e2a5683000b5057d25ec10908784c631d44124c04
- checksum deepset-prompt-injections-test-0000.parquet: sha256 39ac797cabc157eeed58435a08593b2952bb6cb16fc394a2d383f447cc7b246e
- checksum amazon-polarity-train-0000.parquet: sha256 57c367f8c74210dde3742b17d103af33820df3af39d029f2a5051a6f87810661
- checksum amazon-polarity-test-0000.parquet: sha256 65613cc6ec1ab30e19c4dcb8d8fa5612159d77bfa493704b4a9a9c167424992e
- checksum civil-comments-train-0000.parquet: sha256 c20f01c3aecbdd942886cacb0ee67e995df33bc712a622fde75927ed3d6ccefe
- checksum civil-comments-test-0000.parquet: sha256 410f803ff161e7c4ba005db7de5b444cac413f4861bf056b0fd69d670d75aa08
- checksum sms-spam-collection.zip: sha256 1587ea43e58e82b14ff1f5425c88e17f8496bfcdb67a583dbff9eefaf9963ce3

Recorded by the owner from a `train.yml` run with `record_checksums` on 2026-12-21 (commit 197ac51). The files are the first shard (0000) of each split. The hashes pin the files as they were on that day: they detect a later change, they do not prove the files are authentic.
