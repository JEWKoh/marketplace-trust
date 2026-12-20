"""T-CON-003: the pydantic models of the trust service accept the same example files as zod."""
import json
from pathlib import Path

import pytest
from pydantic import ValidationError

from trust_models import MODELS

CONTRACTS = Path(__file__).resolve().parents[2] / "contracts" / "trust"
CASES = [(endpoint, kind) for (endpoint, kind) in MODELS]


def load(endpoint: str, suffix: str) -> dict[str, list[object]]:
    path = CONTRACTS / "examples" / f"{endpoint}.{suffix}.json"
    return json.loads(path.read_text(encoding="utf-8"))


def test_every_zod_schema_has_a_pydantic_model() -> None:
    schemas = {p.name.removesuffix(".schema.ts") for p in CONTRACTS.glob("*.schema.ts")}
    assert schemas == {endpoint for endpoint, _ in MODELS}


@pytest.mark.parametrize(("endpoint", "kind"), CASES)
def test_t_con_003_valid_examples_pass(endpoint: str, kind: str) -> None:
    examples = load(endpoint, "valid")[kind]
    assert examples
    for example in examples:
        MODELS[(endpoint, kind)].model_validate(example)


@pytest.mark.parametrize(("endpoint", "kind"), CASES)
def test_t_con_003_invalid_examples_fail(endpoint: str, kind: str) -> None:
    examples = load(endpoint, "invalid")[kind]
    assert examples
    for example in examples:
        with pytest.raises(ValidationError):
            MODELS[(endpoint, kind)].model_validate(example)
