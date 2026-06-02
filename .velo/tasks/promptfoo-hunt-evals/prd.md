# PRD — Velo Hunt Eval on promptfoo

**Product**: velo-eval-system  
**Task**: promptfoo-hunt-evals  
**Date**: 2026-06-02  
**Status**: Approved — scope locked

---

## Problem Statement

The velo-eval repo carries ~1,750 LOC of custom Python harness (inspect-ai runner, LLM judge, SQLite persistence, exit-code matrix, Pydantic dataset models) that must be maintained alongside the Velo plugin itself. This is reinventing the wheel: promptfoo is a mature, actively maintained open-source eval runner that already handles provider dispatch (including `claude -p` subprocess calls), assertion/grading, YAML-defined test suites, and human-readable pass/fail reporting.

Maintainers spend time on harness bugs rather than on the eval corpus. The harness is also the reason Hunt mode has no coverage: adding a new skill to the old harness required new solver, scorer, and persistence wiring. promptfoo eliminates that overhead.

This pass retires the custom harness and ships the first promptfoo eval suite: **Hunt mode** (symptom → hypothesis → root cause → handoff). Hunt is the highest-value target because it is a stateful, multi-phase skill with an explicit contract the eval can verify.

---

## Goals

1. Retire the custom Python harness (evals/framework/, evals/profiles/, evals/cli.py, inspect-ai dep, mirror unit tests) — no more harness maintenance burden.
2. Ship a promptfoo eval suite that proves a live `/velo:hunt` run progresses through its phases in order and reaches a clean handoff.
3. Establish the promptfoo pattern so future eval suites (routing, artifacts, handover) can be added by dropping in YAML + assertions with no harness code.

## Non-Goals

- **No port of routing / artifacts / e2e / PM coverage.** That corpus stays on disk in `dataset/`; porting is a future pass. This is a deliberate, accepted coverage gap — Hunt coverage replaces zero existing coverage; nothing regresses on removed suites that already ran against the old harness.
- **No CI gate.** The eval is informational v1; merge blocking is deferred (existing policy, unchanged).
- **No UI / dashboard.** Terminal output via `promptfoo eval` is sufficient.
- **No mocks in eval suites.** Suites hit real `claude -p` + real Anthropic API. Mocks are unit-test only.
- **No porting of calibration-anchor pattern** from the old harness into promptfoo in this pass — Hunt uses generation-only scenarios.

---

## User Stories

**US-1 — Run Hunt eval**  
As a maintainer, I can run `npx promptfoo eval` (or `promptfoo eval`) from the repo root and get a pass/fail verdict on the Hunt eval suite against the live Velo plugin.  
*AC*: Command exits 0 on all-pass, non-zero on any failure; output names which test cases passed/failed.

**US-2 — Phase ordering verified**  
As a maintainer, I can trust that a passing Hunt run proves the plugin emitted phases in the required order: HYPOTHESIZE (Hunt board) → INVESTIGATE (evidence steps) → CONFIRM (root cause declaration) → HANDOFF (handoff brief).  
*AC*: Each test case's assertions enforce ordering — a run that jumps from symptom directly to HANDOFF without a Hunt board fails.

**US-3 — Root cause declaration present**  
As a maintainer, I can confirm that a passing Hunt run contains a well-formed root cause declaration (Location, Mechanism, Trigger conditions) as specified in the Hunt skill.  
*AC*: Assertion checks for the canonical `Root cause confirmed.` header and the three required fields.

**US-4 — Handoff brief present**  
As a maintainer, I can confirm that a passing Hunt run ends with a D13-format handoff brief (Root cause, Fix approach, Verifying test fields).  
*AC*: Assertion checks for the `> Root cause:` / `> Fix approach:` / `> Verifying test:` block in output.

**US-5 — Hunt board rendered**  
As a maintainer, I can confirm that the plugin rendered a Hunt board with all required counters during the investigation.  
*AC*: Assertion detects `### Hunt board` header and `Counters:` line in the output.

**US-6 — Timeout is a hard failure**  
As a maintainer, I can trust that a Hunt run that does not complete within the time budget counts as a FAIL, not a skip.  
*AC*: promptfoo provider timeout configured; timed-out cases appear as failures in the report.

**US-7 — No mocks in suite**  
As a maintainer, I can trust that the eval suite does not stub or mock the Velo plugin — every run exercises the real `claude -p` subprocess.  
*AC*: No mock/stub configuration in promptfoo YAML or provider definition; `claude -p` invocation is direct.

**US-8 — Harness removed cleanly**  
As a maintainer, I can confirm the repo no longer carries the custom Python harness or its test mirror.  
*AC*: `evals/framework/`, `evals/profiles/`, `evals/cli.py`, `evals/__main__.py` deleted; `inspect-ai` removed from `pyproject.toml`; `tests/framework/` and `tests/profiles/` deleted; `pyproject.toml` retains only Python dev tooling.

---

## Prioritisation

**Must-have**
- Remove custom harness (evals/framework, evals/profiles, evals/cli.py, __main__.py, inspect-ai dep, mirror tests)
- promptfoo config (`promptfooconfig.yaml`) with Hunt provider wired to real `claude -p`
- Hunt eval scenarios (≤5 in v1) with self-contained repo fixture context
- Phase-ordering assertions (US-2 through US-5)
- Timeout-as-failure configuration (US-6)
- `ANTHROPIC_API_KEY` env requirement documented in README

**Nice-to-have (future pass)**
- LLM-judge assertions for Hunt output quality (not just presence of phase markers)
- Multiple Hunt scenarios covering STALLED and ABANDON branches
- promptfoo coverage for routing / artifacts / e2e axes

---

## Edge Cases

- Hunt run skips HYPOTHESIZE and jumps to root cause — must fail phase-ordering assertion
- Hunt run emits Hunt board but never reaches CONFIRM — must fail on missing root cause declaration
- Hunt run reaches HANDOFF without the `> Root cause:` / `> Fix approach:` / `> Verifying test:` triple — must fail handoff-brief assertion
- Hunt run loops (STALLED → INVESTIGATE repeatedly) and hits the 15-step hard cap — must fail as ABANDON, not pass
- Hunt run times out before emitting any output — must count as FAIL, not skip or error
- Scenario fixture supplies no solvable root cause in the provided context — model cannot confirm; run hits ABANDON; must be detected as a broken scenario (dataset defect, not eval pass)
- `claude -p` binary not on PATH — promptfoo provider fails with a clear error; maintainer sees actionable message
- `ANTHROPIC_API_KEY` missing from env — `claude -p` exits non-zero immediately; promptfoo reports failure with diagnostic context
- Phase marker present in quoted user content (prompt injection) — assertion must not be tricked; prefer structural markers (headers) over arbitrary content matches

---

## Dependencies

- **Real `claude -p` CLI** — must be on PATH; version that loads the Velo plugin via `--allowedTools` or plugin config
- **Velo plugin path** — `VELOEVAL_PLUGIN_ROOT` (or equivalent promptfoo env var) must resolve to the live Velo repo; the Hunt skill must be loadable from that path
- **Anthropic API key** — `ANTHROPIC_API_KEY` in environment; no mocks
- **Node / npm toolchain** — promptfoo is a Node tool; `node >= 18` and `npm` (or `npx`) required alongside existing Python toolchain; this is an accepted new dependency
- **Dataset fixtures** — `dataset/` YAML and fixture files are preserved (not removed with the harness); Hunt scenarios may reference existing seed repos in `dataset/seeds/` for self-contained context
- **Python toolchain retained** — `pyproject.toml` keeps Python dev deps (pytest, ruff, mypy) for any remaining unit tests; only harness + inspect-ai deps are removed
