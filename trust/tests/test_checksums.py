"""F-TRU-10: dataset files are checked against DATA.md and a missing or different checksum stops the run."""
import hashlib
from pathlib import Path

import pytest

from training import checksums

GOOD = "a" * 64


def test_t_tru_025_recorded_checksums_are_read_from_data_md(tmp_path: Path) -> None:
    md = tmp_path / "DATA.md"
    md.write_text(f"text\n- checksum a.parquet: sha256 {GOOD}\n- checksum b.zip: Not verified\n", encoding="utf-8")
    assert checksums.read_recorded(md) == {"a.parquet": GOOD}


def test_t_tru_025_a_missing_checksum_fails_before_download() -> None:
    with pytest.raises(checksums.ChecksumError, match="b.zip"):
        checksums.require_recorded(["a.parquet", "b.zip"], {"a.parquet": GOOD})


def test_t_tru_025_a_file_without_a_record_is_rejected(tmp_path: Path) -> None:
    f = tmp_path / "a.bin"
    f.write_bytes(b"x")
    with pytest.raises(checksums.ChecksumError, match="no checksum"):
        checksums.verify_file(f, {})


def test_t_tru_025_a_different_checksum_is_rejected(tmp_path: Path) -> None:
    f = tmp_path / "a.bin"
    f.write_bytes(b"x")
    with pytest.raises(checksums.ChecksumError, match="differs"):
        checksums.verify_file(f, {"a.bin": GOOD})


def test_t_tru_025_a_matching_checksum_passes(tmp_path: Path) -> None:
    f = tmp_path / "a.bin"
    f.write_bytes(b"x")
    checksums.verify_file(f, {"a.bin": hashlib.sha256(b"x").hexdigest()})


def test_t_tru_025_the_real_data_md_has_no_checksum_yet_so_the_run_stops() -> None:
    from training import datasets
    from training.run import DATA_MD

    recorded = checksums.read_recorded(DATA_MD)
    if not all(name in recorded for name in datasets.source_names()):
        with pytest.raises(checksums.ChecksumError):
            checksums.require_recorded(datasets.source_names(), recorded)
