"""Trains the four text models from <model>.csv files (text,label,split) and writes metrics.json (F-TRU-10)."""
import csv
from pathlib import Path

from training.evaluate import baseline_predictions
from training.make_metrics import SEED, build_entry, build_report, write_metrics
from training.text_model import train_text_model, write_model

MODEL_NAMES = ["injection", "toxicity", "spam", "sentiment"]


def read_split(path: Path) -> dict[str, tuple[list[str], list[int]]]:
    rows: dict[str, tuple[list[str], list[int]]] = {"train": ([], []), "test": ([], [])}
    with path.open(newline="", encoding="utf-8") as handle:
        for row in csv.DictReader(handle):
            split = row["split"]
            if split not in rows:
                raise ValueError(f"{path.name}: split must be train or test, got {split!r}")
            if row["label"] not in ("0", "1"):
                raise ValueError(f"{path.name}: label must be 0 or 1, got {row['label']!r}")
            rows[split][0].append(row["text"])
            rows[split][1].append(int(row["label"]))
    for split, (texts, labels) in rows.items():
        if not texts:
            raise ValueError(f"{path.name}: no {split} rows")
        if split == "train" and len(set(labels)) < 2:
            raise ValueError(f"{path.name}: the train rows need both labels")
    return rows


def run_pipeline(
    data_dir: Path,
    out_dir: Path,
    seed: int = SEED,
    dataset_files: dict[str, list[str]] | None = None,
) -> Path:
    """Writes <out_dir>/metrics.json and <out_dir>/models/<name>.json, returns the metrics path."""
    if seed != SEED:
        raise ValueError(f"the seed is fixed to {SEED}")
    data_dir, out_dir = Path(data_dir), Path(out_dir)
    models_dir = out_dir / "models"
    models_dir.mkdir(parents=True, exist_ok=True)
    entries = []
    for name in MODEL_NAMES:
        files = (dataset_files or {}).get(name, [f"{name}.csv"])
        split = read_split(data_dir / f"{name}.csv")
        (train_texts, train_labels), (test_texts, test_labels) = split["train"], split["test"]
        document, predicted = train_text_model(name, train_texts, train_labels, test_texts, seed, files)
        write_model(document, models_dir / f"{name}.json")
        entries.append(
            build_entry(name, test_labels, predicted, baseline_predictions(len(test_labels)), len(train_texts), files)
        )
    return write_metrics(build_report(entries), out_dir / "metrics.json")
