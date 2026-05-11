"""Baseline tests for flask-skeleton — must pass on the clean seed."""
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import app


def test_index_returns_200():
    status, body = app.dispatch("GET", "/")
    assert status == 200


def test_index_hello_world():
    status, body = app.dispatch("GET", "/")
    assert body["message"] == "hello world"


def test_ping_returns_200():
    status, body = app.dispatch("GET", "/ping")
    assert status == 200


def test_ping_body():
    status, body = app.dispatch("GET", "/ping")
    assert body["pong"] is True


def test_unknown_route_returns_404():
    status, body = app.dispatch("GET", "/does-not-exist")
    assert status == 404


def test_import_app():
    """Smoke: the module imports without errors."""
    import app as a
    assert hasattr(a, "dispatch")
