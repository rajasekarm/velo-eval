"""Baseline tests for fastapi-skeleton — must pass on the clean seed."""
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import app


def test_root_returns_200():
    status, body = app.dispatch("GET", "/")
    assert status == 200


def test_root_message():
    status, body = app.dispatch("GET", "/")
    assert "message" in body


def test_list_items_returns_200():
    status, body = app.dispatch("GET", "/items")
    assert status == 200
    assert isinstance(body, list)


def test_status_returns_200():
    status, body = app.dispatch("GET", "/status")
    assert status == 200
    assert body.get("status") == "running"


def test_unknown_route_404():
    status, body = app.dispatch("GET", "/nope")
    assert status == 404


def test_import_app():
    import app as a
    assert hasattr(a, "dispatch")
