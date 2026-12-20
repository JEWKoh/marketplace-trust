"""Downloads the four source datasets and writes <model>.csv files (text,label,split). Runs only in GitHub Actions.

Hugging Face file URLs are resolved at run time from the dataset viewer /parquet endpoint. Not verified: that answer for our datasets and the column names (DATA.md).
Sampling follows DATA.md: seed 42, stratified where DATA.md says so.
"""
import csv
import json
import random
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path
from typing import Any

SEED = 42
VIEWER = "https://datasets-server.huggingface.co/parquet?dataset={id}"
VIEWER_HOST = "datasets-server.huggingface.co"
FILE_HOST = "huggingface.co"
UCI_ZIP = "https://archive.ics.uci.edu/static/public/228/sms+spam+collection.zip"


def _hf(dataset: str) -> str:
    return VIEWER.format(id=dataset)


# model -> list of (local file name, url). The local file name is the key of the checksum in DATA.md.
# For a Hugging Face file the url is the dataset viewer address of the dataset; the file url is resolved at run time
# (see HF_SPLITS and resolve_url). The UCI zip url is the file itself.
SOURCES: dict[str, list[tuple[str, str]]] = {
    "injection": [
        ("deepset-prompt-injections-train-0000.parquet", _hf("deepset/prompt-injections")),
        ("deepset-prompt-injections-test-0000.parquet", _hf("deepset/prompt-injections")),
    ],
    "sentiment": [
        ("amazon-polarity-train-0000.parquet", _hf("fancyzhx/amazon_polarity")),
        ("amazon-polarity-test-0000.parquet", _hf("fancyzhx/amazon_polarity")),
    ],
    "toxicity": [
        ("civil-comments-train-0000.parquet", _hf("google/civil_comments")),
        ("civil-comments-test-0000.parquet", _hf("google/civil_comments")),
    ],
    "spam": [("sms-spam-collection.zip", UCI_ZIP)],
}

# local file name -> split to take from the viewer answer. Only shard 0000 of the split is downloaded (D-69).
HF_SPLITS: dict[str, str] = {
    name: "train" if "-train-" in name else "test" for files in SOURCES.values() for name, url in files if url.startswith("https://datasets-server.")
}


def source_names() -> list[str]:
    return [name for files in SOURCES.values() for name, _ in files]


def _check_https_host(url: str, host: str) -> None:
    parts = urllib.parse.urlsplit(url)
    if parts.scheme != "https" or parts.hostname != host or parts.username is not None or parts.port not in (None, 443):
        raise ValueError(f"only https://{host} is allowed, got: {url}")


def parquet_url_for(payload: dict[str, Any], split: str) -> str:
    """Returns the url of shard 0000 of `split` from the JSON of the datasets-server /parquet endpoint."""
    entries = [e for e in payload.get("parquet_files", []) if isinstance(e, dict) and e.get("split") == split]
    if not entries:
        raise ValueError(f"the dataset viewer lists no parquet file for split {split!r}")
    configs = sorted({str(e.get("config")) for e in entries})
    if len(configs) > 1:
        raise ValueError(f"split {split!r} appears in more than one config: {', '.join(configs)}")
    for entry in entries:
        url = str(entry.get("url"))
        _check_file_url(url)
        if url.endswith("/0000.parquet"):
            return url
    raise ValueError(f"no shard 0000 for split {split!r} in config {configs[0]!r}")


def _check_file_url(url: str) -> None:
    try:
        _check_https_host(url, FILE_HOST)
    except ValueError as error:
        raise ValueError(f"the dataset viewer gave a url that is not on https://{FILE_HOST}: {url}") from error


class _SameHostRedirect(urllib.request.HTTPRedirectHandler):
    """The viewer call must stay on its own host: a redirect elsewhere is an error."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):  # type: ignore[no-untyped-def]
        _check_https_host(newurl, VIEWER_HOST)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


class _HttpsRedirect(urllib.request.HTTPRedirectHandler):
    """File downloads may move to a CDN host, but never to a plain http address. The sha256 gate decides on content."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):  # type: ignore[no-untyped-def]
        if urllib.parse.urlsplit(newurl).scheme != "https":
            raise ValueError(f"redirect to a non-https address refused: {newurl}")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def _open(url: str, handler: urllib.request.HTTPRedirectHandler):  # type: ignore[no-untyped-def]
    opener = urllib.request.build_opener(handler)
    try:
        return opener.open(url, timeout=120)
    except urllib.error.HTTPError as error:
        raise RuntimeError(f"download failed: HTTP {error.code} {error.reason} for {url}") from error
    except urllib.error.URLError as error:
        raise RuntimeError(f"download failed: {error.reason} for {url}") from error


def resolve_url(viewer_url: str, split: str) -> str:
    _check_https_host(viewer_url, VIEWER_HOST)
    with _open(viewer_url, _SameHostRedirect()) as response:
        payload = json.load(response)
    try:
        return parquet_url_for(payload, split)
    except ValueError as error:
        raise ValueError(f"{error} (from {viewer_url})") from error


def download(url: str, target: Path) -> None:
    if not url.startswith("https://"):
        raise ValueError(f"only https sources are allowed: {url}")
    with _open(url, _HttpsRedirect()) as response, target.open("wb") as handle:
        while chunk := response.read(1 << 20):
            handle.write(chunk)


def download_all(raw_dir: Path) -> None:
    raw_dir.mkdir(parents=True, exist_ok=True)
    for files in SOURCES.values():
        for name, url in files:
            if name in HF_SPLITS:
                url = resolve_url(url, HF_SPLITS[name])
            print(f"download {name} from {url}", flush=True)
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
