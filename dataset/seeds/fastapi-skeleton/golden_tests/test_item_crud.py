"""Golden tests: POST /items CRUD — FAIL on clean seed, PASS after velo adds it.

Expected after feature added:
  POST /items  body={"name": str, "price": float}  -> 201, {"id": int, "name": str, "price": float}
  GET  /items/<id>                                   -> 200, item dict
  DELETE /items/<id>                                 -> 200, {"deleted": true}
"""
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import app


def _reset():
    app._ITEMS.clear()
    app._NEXT_ID = 1


def test_create_item_returns_201():
    _reset()
    status, body = app.dispatch("POST", "/items", body={"name": "Widget", "price": 9.99})
    assert status == 201, f"Expected 201, got {status}"
    assert "id" in body
    assert body["name"] == "Widget"
    assert abs(body["price"] - 9.99) < 0.001


def test_get_item_by_id():
    _reset()
    _, created = app.dispatch("POST", "/items", body={"name": "Gadget", "price": 4.99})
    item_id = created["id"]
    status, body = app.dispatch("GET", f"/items/{item_id}", item_id=item_id)
    assert status == 200
    assert body["id"] == item_id


def test_get_item_not_found():
    _reset()
    status, body = app.dispatch("GET", "/items/99999", item_id=99999)
    assert status == 404
