# Limitations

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

UCI SMS Spam Collection, licensed CC BY 4.0, is used to train the spam model. Source: https://archive.ics.uci.edu/dataset/228/sms+spam+collection. See NOTICE.md for the attribution.

The other datasets and their licences are in DATA.md and NOTICE.md. Licences were read from search results of their pages on 2026-12-21 (not downloaded) and are re-checked by the first task of the trust Part (K-5.2.1). The Hugging Face copy of the SMS data lists its licence as unknown, so UCI is the source (D-48).
