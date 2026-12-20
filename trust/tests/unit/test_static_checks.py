"""NF-SEC-10, F-TRU-08, NF-DAT-04, NF-ZT-01, NF-ZT-04, NF-ZT-06, NF-COD-01: checks on the trust source tree (K-5.3.1)."""
import ast
import re
from pathlib import Path

import pytest

TRUST = Path(__file__).resolve().parents[2]
SRC = TRUST / "src"
FILES = sorted(SRC.rglob("*.py"))

LOADERS = {"pickle", "cPickle", "joblib", "dill", "cloudpickle", "shelve", "marshal", "yaml"}
EXECUTORS = {"subprocess", "os", "importlib", "ctypes", "runpy", "pty"}
DRIVERS = {"psycopg", "psycopg2", "psycopg3", "asyncpg", "sqlalchemy", "sqlite3", "pymongo", "pymysql", "mysql", "databases", "peewee", "tortoise", "redis", "aiosqlite", "orm"}
TRAINING_ONLY = {"sklearn", "numpy", "scipy", "pandas", "pyarrow", "training"}
FORBIDDEN_NAMES = {"eval", "exec", "compile", "__import__", "render_template_string"}  # bare calls (re.compile is fine)
FORBIDDEN_ATTRS = {"system", "popen", "Popen", "check_output", "check_call", "render_template_string"}


def imports(path: Path) -> set[str]:
    found: set[str] = set()
    for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
        if isinstance(node, ast.Import):
            found.update(alias.name.split(".")[0] for alias in node.names)
        elif isinstance(node, ast.ImportFrom):
            found.add(("." * node.level) + (node.module or ""))
    return found


def test_the_source_tree_exists() -> None:
    assert FILES, "trust/src has no Python files"


def test_t_tru_021_no_pickle_joblib_or_code_running_loader_is_imported() -> None:
    for path in FILES:
        assert not (imports(path) & LOADERS), f"{path.name} imports a loader that can run code"


def test_t_sec_019_no_eval_exec_subprocess_or_os_system() -> None:
    for path in FILES:
        assert not (imports(path) & (EXECUTORS - {"os"})), f"{path.name} imports a process or import helper"
        tree = ast.parse(path.read_text(encoding="utf-8"))
        for node in ast.walk(tree):
            if isinstance(node, ast.Call):
                if isinstance(node.func, ast.Name):
                    assert node.func.id not in FORBIDDEN_NAMES, f"{path.name}:{node.lineno} calls {node.func.id}"
                if isinstance(node.func, ast.Attribute):
                    assert node.func.attr not in FORBIDDEN_ATTRS, f"{path.name}:{node.lineno} calls .{node.func.attr}"
            if isinstance(node, ast.Attribute) and isinstance(node.value, ast.Name) and node.value.id == "os":
                assert node.attr not in {"system", "popen", "spawn", "exec", "execv", "execl", "fork"}, f"{path.name}:{node.lineno} uses os.{node.attr}"


def test_t_sec_019_the_static_check_catches_a_planted_violation(tmp_path: Path) -> None:
    planted = tmp_path / "bad.py"
    planted.write_text("import pickle\nx = eval('1')\n", encoding="utf-8")
    assert imports(planted) & LOADERS
    assert any(isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and n.func.id == "eval" for n in ast.walk(ast.parse(planted.read_text())))


def test_t_dat_008_no_database_driver_in_the_requirements_or_the_source() -> None:
    requirements = (TRUST / "requirements.txt").read_text(encoding="utf-8").lower()
    names = {re.split(r"[=<>~! \[]", line.strip())[0] for line in requirements.splitlines() if line.strip() and not line.startswith("#")}
    assert not (names & DRIVERS), names & DRIVERS
    for path in FILES:
        assert not ({i.split(".")[0] for i in imports(path)} & DRIVERS), f"{path.name} imports a database driver"


def test_the_running_service_does_not_import_training_packages() -> None:
    for path in FILES:
        assert not ({i.split(".")[0] for i in imports(path)} & TRAINING_ONLY), f"{path.name} imports a training-only package"


def test_t_zt_002_the_token_compare_uses_hmac_compare_digest() -> None:
    source = (SRC / "routes" / "service_auth.py").read_text(encoding="utf-8")
    assert "hmac.compare_digest" in source
    for path in FILES:
        text = path.read_text(encoding="utf-8")
        assert not re.search(r"(token|bearer)\w*\s*(==|!=)", text, re.IGNORECASE), f"{path.name} compares a token with =="


def test_t_zt_004_the_service_reads_only_its_three_receiving_tokens() -> None:
    names = set()
    for path in FILES:
        names |= set(re.findall(r"TOKEN_[A-Z]+_TO_[A-Z]+", path.read_text(encoding="utf-8")))
    assert names == {"TOKEN_CATALOG_TO_TRUST", "TOKEN_COMMUNITY_TO_TRUST", "TOKEN_ORDERS_TO_TRUST"}


def test_t_zt_013_no_bypass_flag_in_the_source_or_the_env_example() -> None:
    root = TRUST.parent
    texts = [p.read_text(encoding="utf-8") for p in FILES] + [(root / ".env.example").read_text(encoding="utf-8")]
    for text in texts:
        assert re.search(r"bypass|skip[-_]auth|dev[-_]token", text, re.IGNORECASE) is None


LAYERS = {"domain": set(), "config": set(), "services": {"domain"}, "routes": {"domain", "services", "config"}}


def test_t_cod_001_layer_check() -> None:
    violations = []
    for path in FILES:
        layer = path.relative_to(SRC).parts[0]
        if layer not in LAYERS:
            continue
        for name in imports(path):
            if name.startswith("src."):
                target = name.split(".")[1]
                if target != layer and target not in LAYERS[layer]:
                    violations.append(f"{path.relative_to(SRC)} imports {name}")
    assert violations == []


def test_t_cod_001_the_layer_check_finds_a_planted_violation(tmp_path: Path) -> None:
    planted = tmp_path / "bad.py"
    planted.write_text("from src.routes.app import create_app\n", encoding="utf-8")
    assert "src.routes.app" in imports(planted)
