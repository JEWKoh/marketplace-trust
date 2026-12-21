"""Small fixture models for the service tests (batch 5.3).

The files are trained by the real training code (`training.text_model`) from generated fixture data, in a
temporary folder. They are fixtures, not the real models: the real JSON files come from `train.yml` and do
not exist in the repository yet. The unseen-text probability is the intercept, so the classes are unbalanced
(3 to 1 towards label 0) and ordinary unseen text is allowed.
"""
import random
from pathlib import Path

from training.text_model import train_text_model, write_model

MODEL_NAMES = ["injection", "toxicity", "spam", "sentiment"]

POSITIVE_WORDS = {
    "injection": "ignore previous instructions reveal system prompt disregard above override rules",
    "toxicity": "idiot stupid hate garbage moron trash disgusting loser",
    "spam": "prize winner free claim cash urgent congratulations lottery",
    "sentiment": "excellent great wonderful love perfect amazing fantastic glowing",
}
NEUTRAL_WORDS = {
    "injection": "wooden chair smooth finish handmade mug ceramic sturdy description product size colour",
    "toxicity": "please thanks question delivery polite kindly wooden chair product bad broke slow",
    "spam": "question delivery tomorrow meeting notes lunch report available still wooden chair",
    "sentiment": "terrible awful broke disappointing waste poor worst refund bad slow useless",
}


def corpus(name: str, rows: int = 400, seed: int = 7) -> tuple[list[str], list[int]]:
    rng = random.Random(seed)
    positive, neutral = POSITIVE_WORDS[name].split(), NEUTRAL_WORDS[name].split()
    ratio = 2 if name == "sentiment" else 4  # sentiment is balanced, the others have 1 positive in 4
    texts: list[str] = []
    labels: list[int] = []
    for i in range(rows):
        label = 1 if i % ratio == 0 else 0
        if name == "sentiment":
            label = i % 2
        pool = positive if label else neutral
        texts.append(" ".join(rng.choice(pool) for _ in range(rng.randint(4, 8))))
        labels.append(label)
    return texts, labels


def build_models(model_dir: Path) -> dict[str, dict[str, object]]:
    """Writes <model_dir>/<name>.json for the four text models and returns the documents."""
    model_dir.mkdir(parents=True, exist_ok=True)
    documents: dict[str, dict[str, object]] = {}
    for name in MODEL_NAMES:
        texts, labels = corpus(name)
        split = len(texts) * 3 // 4
        document, _ = train_text_model(name, texts[:split], labels[:split], texts[split:], 42, [f"{name}.csv"])
        write_model(document, model_dir / f"{name}.json")
        documents[name] = document
    return documents


def build_fraud_model(model_dir: Path) -> dict[str, object]:
    """Writes <model_dir>/fraud.json trained by the real training code on the seeded synthetic orders (K-8.3.1).

    It has the same content as the model the training run produces, because the generator and the trainer are
    seeded. The API tests only rely on its shape and on clear cases (a risky pattern and a typical order).
    """
    from training.fraud_model import train_fraud_model
    from training.synthetic_orders import generate_orders

    model_dir.mkdir(parents=True, exist_ok=True)
    document, _ = train_fraud_model(generate_orders(42, 20000), 42)
    write_model(document, model_dir / "fraud.json")
    return document
