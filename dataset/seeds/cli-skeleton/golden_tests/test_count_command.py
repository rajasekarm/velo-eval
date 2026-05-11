"""Golden tests: `cli count` command — FAIL on clean seed, PASS after velo adds it.

Expected after feature added:
  cli.py count <words...>  -- prints the count of words provided
  e.g. `cli count a b c`  -> prints "3"

Handler: cli.cmd_count(words: list[str]) -> str  (returns the count as string)
"""
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import cli


def test_cmd_count_exists():
    assert hasattr(cli, "cmd_count"), "cli module must expose cmd_count()"


def test_cmd_count_single_word():
    result = cli.cmd_count(["hello"])
    assert str(result).strip() == "1", f"Expected '1', got {result!r}"


def test_cmd_count_multiple_words():
    result = cli.cmd_count(["a", "b", "c"])
    assert str(result).strip() == "3", f"Expected '3', got {result!r}"


def test_cmd_count_empty():
    result = cli.cmd_count([])
    assert str(result).strip() == "0", f"Expected '0', got {result!r}"


def test_main_count_exit_0():
    rc = cli.main(["count", "one", "two"])
    assert rc == 0, f"Expected exit 0, got {rc}"
