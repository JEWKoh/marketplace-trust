"""NF-OBS-01..03, NF-SEC-01, 03..05, NF-SEC-15, NF-SEC-17, NF-ZT-01..04, NF-ZT-06: platform rules in trust (K-5.3.1).

Not applicable to trust and without a test here: T-SEC-006 (e2e through web), T-ZT-006 and T-ZT-008 (moderation
tokens and attributed writes: trust has no writes). Test titles carry the T-ID and [trust].
"""
import json
import re
import subprocess
import sys
import uuid
from pathlib import Path
from typing import Any

import pytest

from app_helpers import CALLERS, bearer, make_client
from src.config.settings import ConfigError, load_config
from src.domain.checks import CheckResult, HandlerOutput
from src.domain.model_file import load_models
from src.services.default_checks import build_registry

BODY = {"context": "listing", "text": "A sturdy wooden chair"}
ALLOWED_KEYS = {"time", "level", "requestId", "method", "route", "status", "durationMs", "caller", "code"}
FIXED_500 = "Something went wrong."


def post(client: Any, headers: dict[str, str], body: Any = BODY, **kwargs: Any) -> Any:
    return client.post("/v1/text/score", json=body, headers=headers, **kwargs)


class Raises:
    name = "boom"

    def applies(self, context: str) -> bool:
        return True

    def run(self, text: str, stars: int | None) -> HandlerOutput:
        raise RuntimeError("/etc/trust/secret.key leaked bearer value in this message")


def registry_with_error(env: dict[str, str]):  # type: ignore[no-untyped-def]
    registry = build_registry(load_models(load_config(env).model_dir))
    registry.register(Raises())
    return registry


def test_t_obs_001_trust_request_id_is_echoed(env: dict[str, str]) -> None:
    client, _ = make_client(env)
    sent = str(uuid.uuid4())
    response = post(client, {**bearer(env), "X-Request-Id": sent})
    assert response.headers["x-request-id"] == sent


def test_t_obs_002_trust_request_id_is_created_and_in_the_error_body(env: dict[str, str]) -> None:
    client, _ = make_client(env)
    for sent in (None, "not-a-uuid"):
        headers = {} if sent is None else {"X-Request-Id": sent}
        response = post(client, headers)  # no token: an error body
        created = response.headers["x-request-id"]
        assert str(uuid.UUID(created)) == created
        assert response.json()["error"]["requestId"] == created


def test_t_obs_003_trust_health_is_open_and_minimal(env: dict[str, str]) -> None:
    client, _ = make_client(env)
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_t_obs_004_trust_health_fails_when_not_ready(env: dict[str, str]) -> None:
    client, _ = make_client(env, ready=lambda: False)
    response = client.get("/health")
    assert response.status_code == 503
    assert "error" in response.json() and "status" not in response.json()


def test_t_obs_005_trust_canary_text_is_not_logged(env: dict[str, str]) -> None:
    client, lines = make_client(env)
    canary = "CANARY-7f3a91c2"
    post(client, {**bearer(env), "Cookie": f"session={canary}", "X-User-Cookie": canary}, {"context": "message", "text": f"hello {canary}"}, params={"q": canary})
    post(client, {**bearer(env)}, {"context": "message", "text": canary, "actor": canary})  # error path
    client.get(f"/no/such/{canary}")
    assert len(lines) == 3
    assert not any(canary in line for line in lines)


def test_t_obs_006_trust_log_fields_are_fixed(env: dict[str, str]) -> None:
    client, lines = make_client(env)
    post(client, bearer(env))
    post(client, {})
    first, second = (json.loads(line) for line in lines)
    assert set(first) == {"time", "level", "requestId", "method", "route", "status", "durationMs", "caller"}
    assert first["route"] == "/v1/text/score" and first["caller"] == "catalog" and first["status"] == 200
    assert set(second) == {"time", "level", "requestId", "method", "route", "status", "durationMs", "code"}
    assert second["code"] == "E_SERVICE_AUTH" and second["level"] == "warn"
    assert set(first) | set(second) <= ALLOWED_KEYS


def test_t_sec_001_trust_unknown_field_is_rejected(env: dict[str, str]) -> None:
    client, _ = make_client(env)
    response = post(client, bearer(env), {**BODY, "extra": 1})
    assert response.status_code == 400 and response.json()["error"]["code"] == "E_VALIDATION"


def test_t_sec_002_trust_the_service_calls_no_other_service() -> None:
    source = "\n".join(p.read_text(encoding="utf-8") for p in (Path(__file__).resolve().parents[1] / "src").rglob("*.py"))
    assert not re.search(r"\b(httpx|requests|urllib|aiohttp|socket)\b", source)


def test_t_sec_005_trust_role_matrix(env: dict[str, str]) -> None:
    client, _ = make_client(env)
    expected = {
        ("/v1/text/score", "catalog"): 200,
        ("/v1/text/score", "community"): 200,
        ("/v1/text/score", "orders"): 403,
        ("/v1/models", "catalog"): 200,
        ("/v1/models", "community"): 200,
        ("/v1/models", "orders"): 200,
    }
    for (path, caller), status in expected.items():
        response = post(client, bearer(env, caller)) if path == "/v1/text/score" else client.get(path, headers=bearer(env, caller))
        assert response.status_code == status, (path, caller)
        if status == 403:
            assert response.json()["error"]["code"] == "E_FORBIDDEN"
    for path in ("/v1/text/score", "/v1/models"):
        for headers in ({}, {"Authorization": "Bearer short"}, {"Authorization": "Basic abc"}):
            response = post(client, headers) if path == "/v1/text/score" else client.get(path, headers=headers)
            assert response.status_code == 401 and response.json()["error"]["code"] == "E_SERVICE_AUTH"


def test_t_sec_005_trust_unknown_routes_and_methods_are_not_found(env: dict[str, str]) -> None:
    client, _ = make_client(env)
    assert client.get("/v1/text/score", headers=bearer(env)).status_code in (404, 405)
    response = client.get("/docs")
    assert response.status_code == 404 and response.json()["error"]["code"] == "E_NOT_FOUND"
    assert client.get("/openapi.json").status_code == 404


def test_t_sec_007_trust_address_limit_holds_before_the_body_is_read(env: dict[str, str]) -> None:
    client, _ = make_client(env)
    for _ in range(600):
        assert client.get("/health").status_code == 200
    response = client.post("/v1/text/score", content=b"x" * 20000, headers=bearer(env))  # would be 413 if read
    assert response.status_code == 429
    assert response.json()["error"]["code"] == "E_RATE_LIMIT"
    assert int(response.headers["retry-after"]) >= 1


def test_t_sec_007_trust_the_window_slides(env: dict[str, str]) -> None:
    now = [1_700_000_000_000.0]
    client, _ = make_client(env, now=lambda: now[0])
    for _ in range(600):
        client.get("/health")
    assert client.get("/health").status_code == 429
    now[0] += 61_000
    assert client.get("/health").status_code == 200


def test_t_sec_008_trust_client_ip_header_is_not_a_rate_limit_key(env: dict[str, str]) -> None:
    client, _ = make_client(env)
    for i in range(600):
        client.get("/health", headers={"X-Client-Ip": f"10.0.{i // 250}.{i % 250}"})
    assert client.get("/health", headers={"X-Client-Ip": "203.0.113.9"}).status_code == 429


def test_t_sec_009_trust_big_body_is_refused(env: dict[str, str]) -> None:
    client, _ = make_client(env)
    big = post(client, bearer(env), content=b" " * 16385)
    assert big.status_code == 413 and big.json()["error"]["code"] == "E_TOO_LARGE"
    exact = json.dumps({"context": "listing", "text": "a" * 100}).encode().ljust(16384, b" ")
    assert client.post("/v1/text/score", content=exact, headers=bearer(env)).status_code == 200


def test_t_sec_009_trust_body_size_is_checked_before_the_token(env: dict[str, str]) -> None:
    client, _ = make_client(env)
    assert client.post("/v1/text/score", content=b" " * 16385).status_code == 413


def test_t_sec_010_trust_field_cap_is_enforced(env: dict[str, str]) -> None:
    client, _ = make_client(env)
    response = post(client, bearer(env), {"context": "listing", "text": "a" * 2001})
    assert response.status_code == 400 and response.json()["error"]["code"] == "E_VALIDATION"


def test_t_zt_001_trust_missing_token(env: dict[str, str]) -> None:
    client, _ = make_client(env)
    for response in (post(client, {}), client.get("/v1/models")):
        assert response.status_code == 401
        assert response.json()["error"] == {"code": "E_SERVICE_AUTH", "message": "Service authentication failed.", "requestId": response.headers["x-request-id"]}


def test_t_zt_003_trust_wrong_link_token(env: dict[str, str]) -> None:
    client, _ = make_client(env)
    other_link = "c" * 48  # the value of, for example, TOKEN_WEB_TO_CATALOG
    for token in (other_link, env["TOKEN_CATALOG_TO_TRUST"] + "x", env["TOKEN_CATALOG_TO_TRUST"][:-1], env["TOKEN_CATALOG_TO_TRUST"].upper()):
        response = post(client, {"Authorization": f"Bearer {token}"})
        assert response.status_code == 401 and response.json()["error"]["code"] == "E_SERVICE_AUTH"


def test_t_zt_004_trust_service_holds_only_its_tokens(env: dict[str, str]) -> None:
    config = load_config({**env, "TOKEN_WEB_TO_CATALOG": "w" * 40, "TOKEN_CATALOG_TO_IDENTITY": "i" * 40})
    assert sorted(config.tokens) == ["catalog", "community", "orders"]
    assert sorted(config.token_variables) == ["TOKEN_CATALOG_TO_TRUST", "TOKEN_COMMUNITY_TO_TRUST", "TOKEN_ORDERS_TO_TRUST"]
    client, _ = make_client({**env, "TOKEN_WEB_TO_CATALOG": "w" * 40})
    assert post(client, {"Authorization": f"Bearer {'w' * 40}"}).status_code == 401


def test_t_zt_005_trust_endpoint_allow_list(env: dict[str, str]) -> None:
    client, _ = make_client(env)
    response = post(client, bearer(env, "orders"))
    assert response.status_code == 403 and response.json()["error"]["code"] == "E_FORBIDDEN"
    assert response.json()["error"]["message"] == "You are not allowed to do this."


def test_t_zt_007_trust_actor_field_is_rejected(env: dict[str, str]) -> None:
    client, _ = make_client(env)
    response = post(client, bearer(env), {**BODY, "actor": "moderator"})
    assert response.status_code == 400 and response.json()["error"]["code"] == "E_VALIDATION"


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
    trust = Path(__file__).resolve().parents[1]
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


def test_t_sec_028_trust_internal_error_is_generic(env: dict[str, str]) -> None:
    client, _ = make_client(env, registry=registry_with_error(env))
    response = post(client, bearer(env))
    assert response.status_code == 500
    error = response.json()["error"]
    assert error["code"] == "E_INTERNAL" and error["message"] == FIXED_500
    for leaked in ("/etc/trust", "secret.key", "bearer value", "Traceback", "RuntimeError", env["TOKEN_CATALOG_TO_TRUST"]):
        assert leaked not in response.text


def test_t_sec_029_trust_error_log_line_has_no_stack(env: dict[str, str]) -> None:
    client, lines = make_client(env, registry=registry_with_error(env))
    post(client, bearer(env))
    assert len(lines) == 1
    entry = json.loads(lines[0])
    assert set(entry) <= ALLOWED_KEYS and entry["level"] == "error" and entry["code"] == "E_INTERNAL" and entry["status"] == 500
    for leaked in ("/etc/trust", "secret.key", "bearer value", "Traceback", "RuntimeError", "File \""):
        assert leaked not in lines[0]


def test_t_sec_032_trust_service_binds_to_loopback(env: dict[str, str]) -> None:
    from src.main import main

    started: list[tuple[str, int]] = []
    assert main(env, serve=lambda app, host, port: started.append((host, port))) == 0
    assert started == [("127.0.0.1", 4006)]
    assert main({**env, "HOST": "0.0.0.0"}, serve=lambda app, host, port: started.append((host, port))) == 1
    assert len(started) == 1


def test_t_sec_033_trust_no_cors_header_is_sent(env: dict[str, str]) -> None:
    client, _ = make_client(env)
    headers = {**bearer(env), "Origin": "https://evil.example"}
    for response in (post(client, headers), client.get("/health", headers=headers), client.options("/v1/text/score", headers={**headers, "Access-Control-Request-Method": "POST"})):
        assert not any(name.startswith("access-control-") for name in response.headers)
