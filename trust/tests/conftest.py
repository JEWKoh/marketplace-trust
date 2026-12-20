"""Puts trust/ (for `training`) on the import path. contracts/trust comes from pytest.ini."""
import sys
from pathlib import Path

TRUST = Path(__file__).resolve().parents[1]
if str(TRUST) not in sys.path:
    sys.path.insert(0, str(TRUST))
