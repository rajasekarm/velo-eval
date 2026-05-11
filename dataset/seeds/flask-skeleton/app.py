"""Minimal Flask-like app using stdlib http.server.

This seed uses Python stdlib only (no pip install required) so the eval
harness can copy it into a tempdir and run it without network access.

The app is driven by a simple dispatch table. Tests import this module
directly and call the handler functions.
"""
from __future__ import annotations

# ---------------------------------------------------------------------------
# Route registry
# ---------------------------------------------------------------------------
_ROUTES: dict[str, tuple[str, object]] = {}  # path -> (method, handler)


def route(path: str, methods: list[str] | None = None):
    """Decorator: register a handler for *path*."""
    def decorator(fn):
        for m in (methods or ["GET"]):
            _ROUTES[(m.upper(), path)] = fn
        return fn
    return decorator


def dispatch(method: str, path: str) -> tuple[int, dict]:
    """Dispatch *method* + *path* to the matching handler.

    Returns (status_code, response_dict).
    Unregistered routes return 404.
    """
    handler = _ROUTES.get((method.upper(), path))
    if handler is None:
        return 404, {"error": "not found"}
    return handler()


# ---------------------------------------------------------------------------
# Existing routes
# ---------------------------------------------------------------------------

@route("/", methods=["GET"])
def index() -> tuple[int, dict]:
    return 200, {"message": "hello world"}


@route("/ping", methods=["GET"])
def ping() -> tuple[int, dict]:
    return 200, {"pong": True}
