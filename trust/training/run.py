"""Command line of the train workflow: download, check checksums, prepare, train, write metrics.json, check parity.

    python -m training.run --work-dir DIR --out-dir DIR [--record-checksums]

After the export, parity.json is written and one line per model is printed. The run exits 1 if a model is above
the parity tolerance (F-TRU-08).
--record-checksums downloads the files, prints their sha256 lines for DATA.md section 8, and trains nothing.
"""
import argparse
import json
import sys
from pathlib import Path

from training import checksums, datasets
from training.parity import ParityError, format_line
from training.pipeline import run_pipeline

DATA_MD = Path(__file__).resolve().parents[2] / "DATA.md"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--work-dir", type=Path, required=True)
    parser.add_argument("--out-dir", type=Path, required=True)
    parser.add_argument("--record-checksums", action="store_true")
    args = parser.parse_args(argv)
    raw_dir = args.work_dir / "raw"

    if args.record_checksums:
        datasets.download_all(raw_dir)
        for name in datasets.source_names():
            print(f"- checksum {name}: sha256 {checksums.sha256_of(raw_dir / name)}")
        print("Nothing was trained. Check the files, record these lines in DATA.md section 8, and run again.")
        return 0

    recorded = checksums.read_recorded(DATA_MD)
    try:
        checksums.require_recorded(datasets.source_names(), recorded)
        datasets.download_all(raw_dir)
        for name in datasets.source_names():
            checksums.verify_file(raw_dir / name, recorded)
    except checksums.ChecksumError as error:
        print(f"CHECKSUM FAILURE: {error}", file=sys.stderr)
        return 1
    data_dir = args.work_dir / "data"
    datasets.prepare_all(raw_dir, data_dir)
    args.out_dir.mkdir(parents=True, exist_ok=True)
    files = {model: [name for name, _ in sources] for model, sources in datasets.SOURCES.items()}
    try:
        print(run_pipeline(data_dir, args.out_dir, 42, files))
    except ParityError as error:
        for result in error.results:
            print(format_line(result))
        print(f"PARITY FAILURE: {error}", file=sys.stderr)
        return 1
    for result in json.loads((args.out_dir / "parity.json").read_text(encoding="utf-8"))["models"]:
        print(format_line(result))
    return 0


if __name__ == "__main__":
    sys.exit(main())
