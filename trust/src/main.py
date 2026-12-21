"""Starts the trust service. It refuses to start when a token or a model file is missing or invalid (NF-ZT-06, F-TRU-08).

Run from the trust folder with the contracts folder on the path:
    PYTHONPATH=../contracts/trust python -m src.main
"""
import os
import sys
import time
from collections.abc import Callable, Mapping

from fastapi import FastAPI

from src.config.settings import Config, ConfigError, load_config
from src.domain.model_file import ModelFileError, load_fraud_model, load_models
from src.routes.app import AppDeps, create_app
from src.services.checks import CheckRegistry
from src.services.default_checks import build_registry


def _stdout_log(line: str) -> None:
    print(line, flush=True)


def _now_ms() -> float:
    return time.time() * 1000


def build_app(
    config: Config,
    log: Callable[[str], None] = _stdout_log,
    now: Callable[[], float] = _now_ms,
    registry: CheckRegistry | None = None,
    ready: Callable[[], bool] | None = None,
) -> FastAPI:
    models = load_models(config.model_dir)
    fraud = load_fraud_model(config.model_dir / "fraud.json")
    deps = AppDeps(
        tokens=config.tokens,
        registry=registry if registry is not None else build_registry(models),
        models=models,
        fraud=fraud,
        log=log,
        now=now,
        ready=ready if ready is not None else (lambda: len(models) > 0),
    )
    return create_app(deps)


def _serve(app: FastAPI, host: str, port: int) -> None:
    import uvicorn

    uvicorn.run(app, host=host, port=port, log_level="warning", access_log=False)


def main(env: Mapping[str, str] | None = None, serve: Callable[[FastAPI, str, int], object] = _serve) -> int:
    try:
        config = load_config(os.environ if env is None else env)
        app = build_app(config)
    except (ConfigError, ModelFileError) as error:
        print(f"trust: cannot start: {error}", file=sys.stderr)
        return 1
    serve(app, config.host, config.port)
    return 0


if __name__ == "__main__":
    sys.exit(main())
