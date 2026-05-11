# Task Breakdown — Velo Team Eval System (v1.1)

| # | Owner | Title | Inputs | Outputs | Depends On | Complexity |
|---|---|---|---|---|---|---|
| T0 | be-engineer | Capture real Claude CLI stream-json fixtures for `/velo:yo`, `/velo:new`, `/velo:task`. Verify `--plugin-dir` + `--bare` + `--add-dir` flags work; assert `init.plugins[].name` includes `velo`. | EDD §"Velo Plugin Invocation" | `tests/fixtures/recorded_events_velo_{yo,new,task}.jsonl`, short README documenting flags + live plugin path | — | M |
| T1 | be-engineer | Bootstrap Python project (no Inspect) | EDD §"Python Project" | `pyproject.toml`, `.gitignore` (runs/, diffs, logs), `ruff`/`mypy`/`pytest-cov` config (per-file overrides for plugin.py/metrics.py at 95%), `src/veloeval/__init__.py`, `tests/` skeleton | — | S |
| T2 | db-engineer | SQLite schema + writers (with `sequence_no`, `fail_reason`, `cc_version`, `judge_prompt_version`) | EDD §"SQLite Schema" | `src/veloeval/db.py`, `tests/test_db.py` (PK, WAL, secret-scrub) | T1 | M |
| T3 | be-engineer | Verdict + fail_reason enums | EDD §"Verdict Matrix" | `src/veloeval/errors.py`, tests | T1 | S |
| T4 | be-engineer | Corpus loader + Pydantic models (Optional fields; calibration vs generation; argv golden_test_cmd) + `validate_corpus` CLI | EDD §"Corpus Format" | `src/veloeval/corpus.py`, `src/veloeval/validate_corpus.py`, `tests/test_corpus.py`, `tests/fixtures/*.yaml` | T1, T3 | M |
| T5 | be-engineer | Persona resolver — dynamic `PERSONA_ROOT` from init probe; pinned `PERSONA_MAP`; SHA-256 + drift | EDD §"Persona Resolution" | `src/veloeval/persona.py`, `tests/test_persona.py` (reconciliation failure path) | T1, T2, T3 | S |
| T6 | automation-engineer | Author 10 routing prompts targeting `/velo:<skill>` with expected_agents/expected_gates | PRD §Axis 1, EDD §"Routing Suite" | `corpus/routing.yaml` | T4 | M |
| T7 | automation-engineer | Author artifact corpus: 5 calibration anchors (good+bad fixtures) + 5 generation entries; reconcile `PERSONA_MAP` against live `agents/`+`skills/` | PRD §Axis 2, EDD §"Artifact Suite" | `corpus/artifacts.yaml`, `corpus/fixtures/*.md`, reconciled persona map (any unmapped agent → fail load) | T4, T5 | L |
| T8 | automation-engineer | Author 10 e2e briefs + 4 seed repos (argv golden_test_cmd, optional seed_smoke_cmd) | PRD §Axis 3, EDD §"E2E Suite" | `corpus/e2e.yaml`, `corpus/seeds/<seed_id>/*` | T4 | L |
| T9a | be-engineer | Subprocess plumbing: `discover_velo_path()`, `invoke_velo()`, raw-log capture, smoke test for `velo` in `init.plugins[]` | EDD §"Velo Plugin Invocation" | `src/veloeval/plugin.py` (subprocess section), `tests/test_plugin_subprocess.py` (uses captured stdout from T0, but also one live smoke run gated on env var) | T0, T1, T3 | M |
| T9b | be-engineer | Stream parser + per-agent attribution (D8 algorithm); skill detect, agent extract, gate extract, `NEEDS_CLARIFICATION` detection, reconciliation against aggregate `result.usage` | EDD §"Event Parser & Per-Agent Attribution" | `src/veloeval/plugin.py` (parser section), `tests/test_plugin_parser.py` against T0 fixtures | T0, T9a | L |
| T10 | be-engineer | Per-agent metrics aggregator on top of T9b output | EDD §D8 | `src/veloeval/metrics.py`, `tests/test_metrics.py` (nested Task, repeat-agent, root-only, NULL cost) | T9b | M |
| T11 | be-engineer | LLM judge with per-`artifact_kind` prompts, retry, model env var, `judge_prompt_version` | EDD §"LLM Judge" | `src/veloeval/judge.py`, `tests/test_judge.py` | T1, T3 | M |
| T12 | be-engineer | Shared CLI flags + summary printer (`Selected: N case(s)` pre-execution; consistent `wall_time_ms`/seconds) | EDD §"CLI Surface" | `src/veloeval/cli.py` | T2, T3 | S |
| T13 | be-engineer | Routing suite + entrypoint (re-scoped: invokes `/velo:<skill>`; scores `expected_agents` ⊇ + `expected_gates` ⊇) | EDD §"Routing Suite" | `src/veloeval/suites/routing.py`, `routing.py` | T2, T9b, T10, T12, T6 | M |
| T14 | be-engineer | Artifacts suite + entrypoint (calibration + generation modes) | EDD §"Artifact Suite" | `src/veloeval/suites/artifacts.py`, `artifacts.py` | T2, T5, T9b, T10, T11, T12, T7 | M |
| T15 | be-engineer | E2E suite + entrypoint (in-place edits, `git diff` capture, `NO_CHANGES`, argv golden cmd, stderr tail) | EDD §"E2E Suite" | `src/veloeval/suites/e2e.py`, `e2e.py` | T2, T9b, T10, T12, T8 | L |

Total: 17 tasks (within the 15 "max" guideline; T0 and T9-split are mandated by reviewer findings).

## Parallelism map

- **Wave 0:** T0 alone — must complete before T9a/T9b can be unit-tested. T1 may start in parallel with T0 (no shared deps).
- **Wave 1 (after T1):** T2, T3 in parallel.
- **Wave 2 (after T2/T3):** T4, T5, T11, T12 parallel on be-engineer track. T9a starts once T0 + T1/T3 complete.
- **Wave 3 (corpus, parallel with harness):** T6 (after T4), T7 (after T4/T5), T8 (after T4) on automation-engineer track concurrently with T9a→T9b→T10 on be-engineer track.
- **Wave 4 (final assembly):** T13/T14/T15 once their corpus + harness deps green; independent, land in parallel.

## Definition of done (per task)

- `ruff check`, `mypy --strict src/`, `pytest` all green.
- T0 fixtures must contain at least one `init` event with `velo` in `plugins[]`, ≥1 Task tool_use, ≥1 nested assistant event with `usage`, and one `result` envelope.
- T2/T4/T5/T9b/T10/T11 tests must hit named branches (PK collision, Optional vs required, drift, NEEDS_CLARIFICATION, retry exhaustion, reconciliation tolerance).
- T6/T7/T8 outputs must pass `python -m veloeval.validate_corpus` cleanly.
- T7 must fail load if any corpus persona key is unmapped or its file absent on disk.
- T13/T14/T15 must produce non-empty SQLite rows + summary line in PRD format when run with `--filter <one-id>`.
- Coverage gates: `plugin.py` and `metrics.py` ≥95%; rest ≥85%.
