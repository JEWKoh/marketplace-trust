"""One JSON log line with the fixed fields only. Bodies, headers, queries, stacks and paths never get in (NF-OBS-03)."""
import json
from typing import Any

LOG_FIELDS = ("time", "level", "requestId", "method", "route", "status", "durationMs", "caller", "code")


def format_log_line(entry: dict[str, Any]) -> str:
    return json.dumps({field: entry[field] for field in LOG_FIELDS if entry.get(field) is not None})
