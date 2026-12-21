"""Puts trust/ (for `training`) on the import path. contracts/trust comes from pytest.ini."""
import sys
from pathlib import Path

TRUST = Path(__file__).resolve().parents[1]
if str(TRUST) not in sys.path:
    sys.path.insert(0, str(TRUST))


# Fixtures for the service tests (batch 5.3). Tokens are generated here, never read from a file.
import secrets  # noqa: E402
from pathlib import Path as _Path  # noqa: E402

import pytest  # noqa: E402

from model_fixtures import build_fraud_model, build_models  # noqa: E402

TOKEN_VARIABLES = ["TOKEN_CATALOG_TO_TRUST", "TOKEN_COMMUNITY_TO_TRUST", "TOKEN_ORDERS_TO_TRUST"]


@pytest.fixture(scope="session")
def fixture_model_dir(tmp_path_factory: pytest.TempPathFactory) -> _Path:
    path = tmp_path_factory.mktemp("models")
    build_models(path)
    build_fraud_model(path)
    return path


@pytest.fixture
def tokens() -> dict[str, str]:
    return {name: secrets.token_hex(24) for name in TOKEN_VARIABLES}


@pytest.fixture
def env(tokens: dict[str, str], fixture_model_dir: _Path) -> dict[str, str]:
    return {**tokens, "MODEL_DIR": str(fixture_model_dir)}
