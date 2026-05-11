"""Baseline tests for cli-skeleton — must pass on the clean seed."""
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import cli


def test_cmd_greet_returns_string():
    result = cli.cmd_greet("World")
    assert result == "Hello, World!"


def test_cmd_greet_uses_name():
    assert "Alice" in cli.cmd_greet("Alice")


def test_cmd_shout_uppercases():
    result = cli.cmd_shout("hello world")
    assert result == "HELLO WORLD"


def test_cmd_shout_already_upper():
    result = cli.cmd_shout("HI")
    assert result == "HI"


def test_main_greet_exit_0():
    rc = cli.main(["greet", "Bob"])
    assert rc == 0


def test_main_shout_exit_0():
    rc = cli.main(["shout", "ping"])
    assert rc == 0


def test_import_cli():
    import cli as c
    assert hasattr(c, "main")
    assert hasattr(c, "build_parser")
