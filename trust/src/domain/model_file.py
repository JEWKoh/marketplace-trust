"""Loads and validates a JSON model file (F-TRU-08). Nothing here runs code from a file.

Only `<name>.json` files are read, at most 5 MB each, and every field is checked. A problem raises ModelFileError,
which stops the start of the service.
"""
import hashlib
import json
import math
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, ValidationError, field_validator

from src.domain.evaluator import TextModel

MAX_MODEL_BYTES = 5 * 1024 * 1024
TOKEN_PATTERN = r"(?u)\b\w\w+\b"
TEXT_MODEL_NAMES = ("injection", "toxicity", "spam", "sentiment")
THRESHOLDS: dict[str, dict[str, float]] = {
    "injection": {"flag": 0.5, "block": 0.9},
    "toxicity": {"flag": 0.5, "block": 0.9},
    "spam": {"flag": 0.5, "block": 0.9},
    "sentiment": {"mixed_low": 0.4, "mixed_high": 0.6},
}


class ModelFileError(Exception):
    """A model file is missing, too big or invalid. The message never holds file content."""


class Training(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    dataset_files: list[str]
    train_size: int
    test_size: int
    seed: int


class TextModelFile(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    format_version: Literal[1]
    kind: Literal["text"]
    name: Literal["injection", "toxicity", "spam", "sentiment"]
    vocabulary: dict[str, int]
    idf: list[float]
    coef: list[float]
    intercept: float
    ngram_range: list[int]
    token_pattern: Literal[r"(?u)\b\w\w+\b"]
    lowercase: bool
    sublinear_tf: bool
    thresholds: dict[str, float]
    training: Training

    @field_validator("ngram_range")
    @classmethod
    def _range(cls, value: list[int]) -> list[int]:
        if len(value) != 2 or not 1 <= value[0] <= value[1] <= 2:
            raise ValueError("ngram_range must be [low, high] inside 1 to 2")
        return value


@dataclass(frozen=True)
class LoadedModel:
    name: str
    format_version: int
    sha256: str
    model: TextModel


def _reject_constant(value: str) -> Any:
    raise ValueError("not a finite number")


def _check_numbers(document: TextModelFile) -> None:
    size = len(document.vocabulary)
    if size == 0 or len(document.idf) != size or len(document.coef) != size:
        raise ValueError("vocabulary, idf and coef must have the same non-zero length")
    if sorted(document.vocabulary.values()) != list(range(size)):
        raise ValueError("vocabulary indexes must be 0 to n-1 without gaps or repeats")
    numbers = [*document.idf, *document.coef, document.intercept]
    if not all(math.isfinite(v) for v in numbers):
        raise ValueError("numbers must be finite")
    if document.thresholds != THRESHOLDS[document.name]:
        raise ValueError("thresholds do not match the service constants")


def load_model(path: Path) -> LoadedModel:
    path = Path(path)
    if path.suffix != ".json":
        raise ModelFileError(f"{path.name}: only .json model files are loaded")
    try:
        size = path.stat().st_size
    except OSError:
        raise ModelFileError(f"{path.name}: the file is missing") from None
    if size > MAX_MODEL_BYTES:
        raise ModelFileError(f"{path.name}: the file is larger than 5 MB")
    try:
        raw = path.read_bytes()
    except OSError:
        raise ModelFileError(f"{path.name}: the file cannot be read") from None
    if len(raw) > MAX_MODEL_BYTES:
        raise ModelFileError(f"{path.name}: the file is larger than 5 MB")
    try:
        data = json.loads(raw.decode("utf-8"), parse_constant=_reject_constant)
    except ValueError:
        raise ModelFileError(f"{path.name}: the file is not valid JSON") from None
    try:
        document = TextModelFile.model_validate(data)
        _check_numbers(document)
    except (ValidationError, ValueError) as error:
        where = ", ".join(".".join(str(p) for p in e["loc"]) for e in error.errors()) if isinstance(error, ValidationError) else "numbers"
        raise ModelFileError(f"{path.name}: the file does not match the model schema ({where})") from None
    if document.name != path.stem:
        raise ModelFileError(f"{path.name}: the name field does not match the file name")
    model = TextModel(
        document.vocabulary,
        document.idf,
        document.coef,
        document.intercept,
        (document.ngram_range[0], document.ngram_range[1]),
        document.token_pattern,
        document.lowercase,
        document.sublinear_tf,
    )
    return LoadedModel(document.name, document.format_version, hashlib.sha256(raw).hexdigest(), model)


def load_models(model_dir: Path, names: tuple[str, ...] = TEXT_MODEL_NAMES) -> dict[str, LoadedModel]:
    """Loads every required model. The first problem stops the start."""
    return {name: load_model(Path(model_dir) / f"{name}.json") for name in names}
