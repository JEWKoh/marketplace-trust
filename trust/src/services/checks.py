"""The registry of check handlers. A new check is a new handler added here, not an edit of the runner (NF-COD-04)."""
from src.domain.checks import CheckHandler


class CheckRegistry:
    def __init__(self) -> None:
        self._handlers: list[CheckHandler] = []

    def register(self, handler: CheckHandler) -> None:
        if any(existing.name == handler.name for existing in self._handlers):
            raise ValueError(f"a handler named {handler.name} is already registered")
        self._handlers.append(handler)

    def handlers_for(self, context: str) -> list[CheckHandler]:
        return [handler for handler in self._handlers if handler.applies(context)]
