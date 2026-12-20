"""NF-ZT-06, NF-SEC-17, F-TRU-08: the service starts only with valid tokens and models (K-5.3.1)."""
import subprocess
import sys
from pathlib import Path

import pytest

from src.config.settings import ConfigError, load_config


@pytest.mark.parametrize("variable", ["TOKEN_CATALOG_TO_TRUST", "TOKEN_COMMUNITY_TO_TRUST", "TOKEN_ORDERS_TO_TRUST", "MODEL_DIR"])
def test_t_zt_011_trust_missing_variable_stops_start(env: dict[str, str], variable: str, capsys: pytest.CaptureFixture[str]) -> None:
    from src.main import main

    broken = {k: v for k, v in env.items() if k != variable}
    with pytest.raises(ConfigError) as caught:
        load_config(broken)
    assert caught.value.variable == variable
    served: list[object] = []
    assert main(broken, serve=lambda app, host, port: served.append(app)) == 1
    assert served == [] and variable in capsys.readouterr().err
    assert env[variable] not in str(caught.value)

def test_t_zt_011_trust_process_exits_with_code_1_and_names_the_variable(tmp_path: Path) -> None:
    trust = Path(__file__).resolve().parents[2]
    contracts = trust.parent / "contracts" / "trust"
    result = subprocess.run(
        [sys.executable, "-m", "src.main"],
        cwd=trust,
        env={"PATH": "/usr/bin:/bin", "PYTHONPATH": str(contracts), "MODEL_DIR": str(tmp_path)},
        capture_output=True,
        text=True,
        timeout=60,
    )
    assert result.returncode == 1
    assert "TOKEN_CATALOG_TO_TRUST" in result.stderr

def test_t_zt_012_trust_short_token_stops_start(env: dict[str, str]) -> None:
    for length in (0, 1, 31):
        with pytest.raises(ConfigError) as caught:
            load_config({**env, "TOKEN_ORDERS_TO_TRUST": "t" * length})
        assert caught.value.variable == "TOKEN_ORDERS_TO_TRUST"
    assert load_config({**env, "TOKEN_ORDERS_TO_TRUST": "t" * 32}).tokens["orders"] == "t" * 32

def test_t_zt_012_trust_equal_tokens_stop_start(env: dict[str, str]) -> None:
    with pytest.raises(ConfigError):
        load_config({**env, "TOKEN_ORDERS_TO_TRUST": env["TOKEN_CATALOG_TO_TRUST"]})

def test_t_sec_032_trust_service_binds_to_loopback(env: dict[str, str]) -> None:
    from src.main import main

    started: list[tuple[str, int]] = []
    assert main(env, serve=lambda app, host, port: started.append((host, port))) == 0
    assert started == [("127.0.0.1", 4006)]
    assert main({**env, "HOST": "0.0.0.0"}, serve=lambda app, host, port: started.append((host, port))) == 1
    assert len(started) == 1

def test_t_tru_020_the_service_does_not_start_without_valid_models(env: dict[str, str], tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    from src.main import main

    served: list[object] = []
    broken = {**env, "MODEL_DIR": str(tmp_path)}
    assert main(broken, serve=lambda app, host, port: served.append(app)) == 1
    assert served == []
    assert "injection" in capsys.readouterr().err
