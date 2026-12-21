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

from src.domain.evaluator import FraudTree, TextModel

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


def _read_document(path: Path) -> tuple[bytes, Any]:
    """The bytes and the parsed JSON of a model file, after the suffix, size and JSON checks."""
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
        return raw, json.loads(raw.decode("utf-8"), parse_constant=_reject_constant)
    except ValueError:
        raise ModelFileError(f"{path.name}: the file is not valid JSON") from None


def _where(error: ValidationError | ValueError) -> str:
    if isinstance(error, ValidationError):
        return ", ".join(".".join(str(p) for p in e["loc"]) for e in error.errors())
    return str(error)  # the checks below raise fixed texts, never file content


def load_model(path: Path) -> LoadedModel:
    path = Path(path)
    raw, data = _read_document(path)
    try:
        document = TextModelFile.model_validate(data)
        _check_numbers(document)
    except (ValidationError, ValueError) as error:
        raise ModelFileError(f"{path.name}: the file does not match the model schema ({_where(error)})") from None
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


FRAUD_FEATURES = ("order_total_cents", "item_count", "max_quantity", "account_age_days", "orders_last_24h", "hour_utc", "country_changed")
FRAUD_BLOCK_THRESHOLD = 0.9
FRAUD_MAX_DEPTH = 6  # D-93: the training code tries depth 2 to 6, so a deeper tree is not one of ours


class InnerNode(BaseModel):
    """A question: an order goes to `left` when its value of feature number `feature` is at or below `threshold`."""

    model_config = ConfigDict(extra="forbid", strict=True)
    feature: int
    threshold: float
    left: int
    right: int


class LeafNode(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    probability: float


class FraudModelFile(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    format_version: Literal[2]
    kind: Literal["fraud"]
    name: Literal["fraud"]
    model_type: Literal["decision_tree"]
    feature_names: list[str]
    nodes: list[InnerNode | LeafNode]
    thresholds: dict[str, float]
    training: Training


@dataclass(frozen=True)
class LoadedFraudModel:
    name: str
    format_version: int
    sha256: str
    model: FraudTree
    flag_threshold: float
    block_threshold: float


def _check_tree(nodes: list[InnerNode | LeafNode]) -> None:
    """The nodes form one tree from nodes[0]: every node has one parent, nothing is unreachable, the depth is within the limit."""
    if not nodes:
        raise ValueError("the tree has no nodes")
    seen: set[int] = set()
    pending = [(0, 0)]  # node index, depth
    while pending:
        index, depth = pending.pop()
        if index in seen:
            raise ValueError("a node is reached twice (a cycle or a shared child)")
        if depth > FRAUD_MAX_DEPTH:
            raise ValueError("the tree is deeper than the limit")
        seen.add(index)
        node = nodes[index]
        if isinstance(node, LeafNode):
            if not (math.isfinite(node.probability) and 0 <= node.probability <= 1):
                raise ValueError("a leaf probability must be a number from 0 to 1")
            continue
        if not 0 <= node.feature < len(FRAUD_FEATURES):
            raise ValueError("a node names a feature that does not exist")
        if not math.isfinite(node.threshold):
            raise ValueError("numbers must be finite")
        for child in (node.left, node.right):
            if not 0 <= child < len(nodes):
                raise ValueError("a node names a child that does not exist")
            pending.append((child, depth + 1))
    if len(seen) != len(nodes):
        raise ValueError("a node is not reached from the root")


def _check_fraud_numbers(document: FraudModelFile) -> None:
    if sorted(document.feature_names) != sorted(FRAUD_FEATURES):
        raise ValueError("feature_names must be the seven order features, each once")
    _check_tree(document.nodes)
    thresholds = document.thresholds
    if set(thresholds) != {"flag", "block"} or thresholds["block"] != FRAUD_BLOCK_THRESHOLD:
        raise ValueError("thresholds must hold flag and block 0.9")
    if not 0 < thresholds["flag"] < FRAUD_BLOCK_THRESHOLD:
        raise ValueError("the flag threshold must be above 0 and below the block threshold")


def load_fraud_model(path: Path) -> LoadedFraudModel:
    """Loads and validates the fraud model file. A problem raises ModelFileError, which stops the start."""
    path = Path(path)
    raw, data = _read_document(path)
    try:
        document = FraudModelFile.model_validate(data)
        _check_fraud_numbers(document)
    except (ValidationError, ValueError) as error:
        raise ModelFileError(f"{path.name}: the file does not match the model schema ({_where(error)})") from None
    if document.name != path.stem:
        raise ModelFileError(f"{path.name}: the name field does not match the file name")
    model = FraudTree(document.feature_names, [node.model_dump() for node in document.nodes])
    return LoadedFraudModel(
        document.name,
        document.format_version,
        hashlib.sha256(raw).hexdigest(),
        model,
        document.thresholds["flag"],
        document.thresholds["block"],
    )
