"""Minimal Python CLI skeleton using argparse (stdlib only).

Existing commands:
  cli.py greet <name>          -- prints "Hello, <name>!"
  cli.py shout <text>          -- prints <text> uppercased

Tests call the handler functions directly (not subprocess) for speed.
"""
from __future__ import annotations

import argparse
import sys


# ---------------------------------------------------------------------------
# Command handlers (pure functions, testable without argparse)
# ---------------------------------------------------------------------------

def cmd_greet(name: str) -> str:
    """Return greeting string for *name*."""
    return f"Hello, {name}!"


def cmd_shout(text: str) -> str:
    """Return uppercased *text*."""
    return text.upper()


# ---------------------------------------------------------------------------
# CLI dispatch
# ---------------------------------------------------------------------------

def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="cli",
        description="Velo-eval CLI skeleton",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    greet_p = sub.add_parser("greet", help="Greet someone")
    greet_p.add_argument("name", help="Name to greet")

    shout_p = sub.add_parser("shout", help="SHOUT some text")
    shout_p.add_argument("text", help="Text to shout")

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    if args.command == "greet":
        print(cmd_greet(args.name))
    elif args.command == "shout":
        print(cmd_shout(args.text))
    else:
        parser.print_help()
        return 1

    return 0


if __name__ == "__main__":
    sys.exit(main())
