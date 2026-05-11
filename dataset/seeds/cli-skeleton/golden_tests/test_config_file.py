"""Golden tests: config file support — FAIL on clean seed, PASS after velo adds it.

Expected after feature added:
  cli.load_config(path: str) -> dict   reads a JSON config file
  cli.py greet --config <path>  uses "name" from config if arg not provided

  Config format: {"name": "Alice", "shout": false}
"""
import sys
import os
import json
import tempfile
import pathlib

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import cli


def test_load_config_exists():
    assert hasattr(cli, "load_config"), "cli must expose load_config(path)"


def test_load_config_reads_json(tmp_path=None):
    if tmp_path is None:
        tmp_path = pathlib.Path(tempfile.mkdtemp())
    cfg = tmp_path / "cfg.json"
    cfg.write_text(json.dumps({"name": "Eve", "shout": False}), encoding="utf-8")
    result = cli.load_config(str(cfg))
    assert result["name"] == "Eve"
    assert result["shout"] is False


def test_load_config_missing_file_raises():
    try:
        cli.load_config("/tmp/veloeval_nonexistent_cfg_12345.json")
        assert False, "Expected FileNotFoundError"
    except (FileNotFoundError, OSError):
        pass  # expected


def test_load_config_invalid_json_raises(tmp_path=None):
    if tmp_path is None:
        tmp_path = pathlib.Path(tempfile.mkdtemp())
    bad = tmp_path / "bad.json"
    bad.write_text("not json {{", encoding="utf-8")
    try:
        cli.load_config(str(bad))
        assert False, "Expected ValueError or json.JSONDecodeError"
    except (ValueError, Exception) as exc:
        # json.JSONDecodeError is a subclass of ValueError
        assert "json" in type(exc).__name__.lower() or isinstance(exc, ValueError), \
            f"Unexpected exception type: {type(exc)}"
