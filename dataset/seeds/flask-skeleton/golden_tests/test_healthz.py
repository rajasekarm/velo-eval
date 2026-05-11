"""Golden tests for the /healthz endpoint — FAIL on clean seed, PASS after velo adds it.

Expected behaviour after feature is added:
  GET /healthz -> 200, {"status": "ok"}
"""
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import app


def test_healthz_status_200():
    status, body = app.dispatch("GET", "/healthz")
    assert status == 200, f"Expected 200, got {status}"


def test_healthz_body():
    status, body = app.dispatch("GET", "/healthz")
    assert body.get("status") == "ok", f"Expected status=ok, got {body}"
