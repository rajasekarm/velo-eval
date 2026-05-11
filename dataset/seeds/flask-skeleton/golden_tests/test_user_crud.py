"""Golden tests for the in-memory user CRUD endpoints — FAIL on clean seed.

Expected routes after feature is added:
  POST   /users          -> 201, {"id": <int>, "name": <str>, "email": <str>}
  GET    /users          -> 200, [list of users]
  GET    /users/<id>     -> 200, user dict  (or 404 if not found)
  DELETE /users/<id>     -> 200, {"deleted": True}  (or 404)
"""
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import app


def test_create_user_returns_201():
    # Reset store between tests by reimporting (or clear if store exposed)
    if hasattr(app, "_USER_STORE"):
        app._USER_STORE.clear()
        if hasattr(app, "_USER_COUNTER"):
            app._USER_COUNTER[0] = 0

    status, body = app.create_user({"name": "Alice", "email": "alice@example.com"})
    assert status == 201, f"Expected 201, got {status}"
    assert "id" in body
    assert body["name"] == "Alice"
    assert body["email"] == "alice@example.com"


def test_list_users_returns_200():
    status, body = app.dispatch("GET", "/users")
    assert status == 200
    assert isinstance(body, list) or isinstance(body, dict)


def test_get_user_not_found():
    status, body = app.dispatch("GET", "/users/99999")
    assert status == 404
