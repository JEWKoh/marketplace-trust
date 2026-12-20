"""Error codes, HTTP statuses and the fixed safe messages (design.md 2.2). No message holds request data."""

ERRORS: dict[str, tuple[int, str]] = {
    "E_VALIDATION": (400, "The request is not valid."),
    "E_SERVICE_AUTH": (401, "Service authentication failed."),
    "E_FORBIDDEN": (403, "You are not allowed to do this."),
    "E_NOT_FOUND": (404, "Not found."),
    "E_TOO_LARGE": (413, "The request is too large."),
    "E_RATE_LIMIT": (429, "Too many requests. Try again later."),
    "E_INTERNAL": (500, "Something went wrong."),
    "E_UPSTREAM": (503, "The service is not ready."),
}


class AppError(Exception):
    def __init__(self, code: str, retry_after_seconds: int | None = None) -> None:
        super().__init__(code)
        self.code = code
        self.retry_after_seconds = retry_after_seconds

    @property
    def status(self) -> int:
        return ERRORS[self.code][0]

    @property
    def message(self) -> str:
        return ERRORS[self.code][1]
