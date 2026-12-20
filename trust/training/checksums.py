"""File checksums recorded in DATA.md. A missing or different checksum stops the run, it is never skipped."""
import hashlib
import re
from pathlib import Path

LINE = re.compile(r"^- checksum (\S+): sha256 ([0-9a-f]{64})$", re.MULTILINE)


class ChecksumError(Exception):
    pass


def read_recorded(data_md: Path) -> dict[str, str]:
    return {name: digest for name, digest in LINE.findall(Path(data_md).read_text(encoding="utf-8"))}


def sha256_of(path: Path) -> str:
    digest = hashlib.sha256()
    with Path(path).open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def require_recorded(names: list[str], recorded: dict[str, str]) -> None:
    """Called before any download: every source file needs a checksum in DATA.md."""
    missing = [name for name in names if name not in recorded]
    if missing:
        raise ChecksumError(
            "no checksum is recorded in DATA.md section 8 for: " + ", ".join(missing)
            + ". Run the train workflow with record_checksums, check the files, and record them first."
        )


def verify_file(path: Path, recorded: dict[str, str]) -> None:
    name = Path(path).name
    if name not in recorded:
        raise ChecksumError(f"no checksum is recorded in DATA.md section 8 for {name}")
    actual = sha256_of(path)
    if actual != recorded[name]:
        raise ChecksumError(f"checksum of {name} differs: DATA.md has {recorded[name]}, the file has {actual}")
