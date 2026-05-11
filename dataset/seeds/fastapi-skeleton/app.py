"""Minimal FastAPI-style app using stdlib only.

Mimics FastAPI's endpoint signature: handlers receive keyword args from a
params dict and return (status_code, response_dict).  No actual FastAPI or
uvicorn needed — tests import this module directly.
"""
from __future__ import annotations

# ---------------------------------------------------------------------------
# Route registry
# ---------------------------------------------------------------------------
_ROUTES: dict[tuple[str, str], object] = {}  # (METHOD, path) -> handler


def get(path: str):
    def decorator(fn):
        _ROUTES[("GET", path)] = fn
        return fn
    return decorator


def post(path: str):
    def decorator(fn):
        _ROUTES[("POST", path)] = fn
        return fn
    return decorator


def dispatch(method: str, path: str, **kwargs) -> tuple[int, object]:
    handler = _ROUTES.get((method.upper(), path))
    if handler is None:
        return 404, {"detail": "Not Found"}
    return handler(**kwargs)


# ---------------------------------------------------------------------------
# In-memory item store
# ---------------------------------------------------------------------------
_ITEMS: dict[int, dict] = {}
_NEXT_ID = 1


# ---------------------------------------------------------------------------
# Existing routes
# ---------------------------------------------------------------------------

@get("/")
def root() -> tuple[int, dict]:
    return 200, {"message": "FastAPI skeleton"}


@get("/items")
def list_items() -> tuple[int, list]:
    return 200, list(_ITEMS.values())


@get("/status")
def status() -> tuple[int, dict]:
    return 200, {"status": "running", "item_count": len(_ITEMS)}
