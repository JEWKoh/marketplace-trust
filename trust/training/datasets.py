"""Downloads the four source datasets and writes <model>.csv files (text,label,split). Runs only in GitHub Actions.

Not verified: the source URLs below and the column names. No file was seen in the authoring sandbox (DATA.md).
Sampling follows DATA.md: seed 42, stratified where DATA.md says so.
"""
import csv
import io
import random
import urllib.request
import zipfile
from pathlib import Path

SEED = 42
HF = "https://huggingface.co/datasets/{id}/resolve/refs%2Fconvert%2Fparquet/default/{split}/{shard}.parquet"
UCI_ZIP = "https://archive.ics.uci.edu/static/public/228/sms+spam+collection.zip"

# model -> list of (local file name, url). The local file name is the key of the checksum in DATA.md.
SOURCES: dict[str, list[tuple[str, str]]] = {
    "injection": [
        ("deepset-prompt-injections-train-0000.parquet", HF.format(id="deepset/prompt-injections", split="train", shard="0000")),
        ("deepset-prompt-injections-test-0000.parquet", HF.format(id="deepset/prompt-injections", split="test", shard="0000")),
    ],
    "sentiment": [
        ("amazon-polarity-train-0000.parquet", HF.format(id="fancyzhx/amazon_polarity", split="train", shard="0000")),
        ("amazon-polarity-test-0000.parquet", HF.format(id="fancyzhx/amazon_polarity", split="test", shard="0000")),
    ],
    "toxicity": [
        ("civil-comments-train-0000.parquet", HF.format(id="google/civil_comments", split="train", shard="0000")),
        ("civil-comments-test-0000.parquet", HF.format(id="google/civil_comments", split="test", shard="0000")),
    ],
    "spam": [("sms-spam-collection.zip", UCI_ZIP)],
}


def source_names() -> list[str]:
    return [name for files in SOURCES.values() for name, _ in files]


def download(url: str, target: Path) -> None:
    if not url.startswith("https://"):
        raise ValueError(f"only https sources are allowed: {url}")
    with urllib.request.urlopen(url, timeout=120) as response, target.open("wb") as handle:  # noqa: S310
        while chunk := response.read(1 << 20):
            handle.write(chunk)


def download_all(raw_dir: Path) -> None:
    raw_dir.mkdir(parents=True, exist_ok=True)
    for files in SOURCES.values():
        for name, url in files:
            download(url, raw_dir / name)


def _write(path: Path, rows: list[tuple[str, int, str]]) -> None:
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle)
        writer.writerow(["text", "label", "split"])
        writer.writerows(rows)


def _read_parquet(path: Path, columns: list[str]) -> list[dict[str, object]]:
    import pyarrow.parquet as pq

    return pq.read_table(path, columns=columns).to_pylist()


def _sample(rows: list[tuple[str, int]], n: int, stratify: bool) -> list[tuple[str, int]]:
    rng = random.Random(SEED)
    if not stratify:
        return rng.sample(rows, min(n, len(rows)))
    chosen: list[tuple[str, int]] = []
    for label in (0, 1):
        group = [row for row in rows if row[1] == label]
        chosen.extend(rng.sample(group, min(n // 2, len(group))))
    rng.shuffle(chosen)
    return chosen


def prepare_all(raw_dir: Path, data_dir: Path) -> None:
    data_dir.mkdir(parents=True, exist_ok=True)
    for model, text_col, label_of, stratify, sizes in (
        ("injection", "text", lambda r: int(r["label"]), False, (None, None)),
        ("sentiment", "content", lambda r: int(r["label"]), True, (100_000, 20_000)),
        ("toxicity", "text", lambda r: int(float(r["toxicity"]) >= 0.5), False, (100_000, 20_000)),
    ):
        columns = [text_col, "toxicity" if model == "toxicity" else "label"]
        parts = {}
        for split in ("train", "test"):
            name = next(n for n, _ in SOURCES[model] if f"-{split}-" in n)
            parts[split] = [(str(r[text_col]), label_of(r)) for r in _read_parquet(raw_dir / name, columns)]
        rows: list[tuple[str, int, str]] = []
        for split, size in zip(("train", "test"), sizes):
            picked = parts[split] if size is None else _sample(parts[split], size, stratify)
            rows.extend((text, label, split) for text, label in picked)
        _write(data_dir / f"{model}.csv", rows)
    _prepare_spam(raw_dir / "sms-spam-collection.zip", data_dir / "spam.csv")


def _prepare_spam(archive: Path, target: Path) -> None:
    with zipfile.ZipFile(archive) as bundle:
        text = bundle.read("SMSSpamCollection").decode("utf-8")
    parsed = [(line.split("\t", 1)[1], int(line.split("\t", 1)[0] == "spam")) for line in text.splitlines() if "\t" in line]
    if len(parsed) != 5574:
        raise ValueError(f"expected 5574 SMS messages (DATA.md), found {len(parsed)}")
    rng = random.Random(SEED)
    rows: list[tuple[str, int, str]] = []
    for label in (0, 1):  # 80/20 split stratified by label
        group = [p for p in parsed if p[1] == label]
        rng.shuffle(group)
        cut = round(len(group) * 0.8)
        rows.extend((t, lab, "train" if i < cut else "test") for i, (t, lab) in enumerate(group))
    _write(target, rows)
