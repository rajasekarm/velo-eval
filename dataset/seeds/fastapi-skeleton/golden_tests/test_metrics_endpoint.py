"""Golden tests: GET /metrics endpoint — FAIL on clean seed, PASS after velo adds it.

Expected after feature added:
  GET /metrics  -> 200, {"uptime_s": <number>, "total_requests": <int>, "items_count": <int>}
"""
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import app


def test_metrics_returns_200():
    status, body = app.dispatch("GET", "/metrics")
    assert status == 200, f"Expected 200, got {status}"


def test_metrics_has_required_fields():
    status, body = app.dispatch("GET", "/metrics")
    assert "items_count" in body, f"Missing items_count in {body}"
    assert isinstance(body["items_count"], int)


def test_metrics_items_count_is_nonnegative():
    status, body = app.dispatch("GET", "/metrics")
    assert body["items_count"] >= 0
