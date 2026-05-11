# Engineering Design Doc — Velo Team Eval System

> Version: 1.1 — 2026-05-10
> Status: Pending approval

## Changelog (1.0 → 1.1)

- **C1**: Fixed Claude CLI flags. Drop fictitious `--plugin velo`. Use `--output-format stream-json --verbose --permission-mode acceptEdits`. Resolve live plugin path dynamically from the `init` event; pin via `--plugin-dir <path>` plus `--bare` + `--add-dir` for hermeticity. Added smoke-test step asserting `velo` in `init.plugins[]`.
- **C2**: Rewrote D8. Per-agent attribution requires streaming `assistant` events, accumulating `usage` per event, grouping via `parent_tool_use_id` chain back to the spawning Task tool's `subagent_type`. Added T0 to capture real fixtures.
- **C3**: Re-scoped routing axis (option a). Corpus prompts target the actual skill via `/velo:<skill> <prompt>`. We score whether the agents/gates *inside the invoked skill body* match expected. We are evaluating Velo's routing logic, not Claude Code's intent classification.
- **C4**: `PERSONA_ROOT` resolved dynamically from `init` event. `PERSONA_MAP` reconciled against live `agents/` directory (`tech-lead.md`, `distinguished-engineer.md`, `product-manager.md`, `be-engineer.md`, `be-reviewer.md` all confirmed present). T7 reconcile-or-fail at corpus load.
- **C5**: E2E contract specified — edits land in-place via `acceptEdits`; `git diff` captured post-run; `NO_CHANGES` is a distinct verdict.
- **C6**: `golden_test_cmd` is `list[str]` (argv); no `shell=True`. Trusted-corpus assumption documented.
- **C7**: **Inspect dropped for v1.** Plain Python with shared scaffolding in `src/veloeval/`. Re-evaluate at >100 prompts.
- **S1**: `JUDGE_PROMPT` parameterised by `artifact_kind`; `judge_prompt_version` column added.
- **S2**: Removed clean-seed pre-check. Replaced with optional `seed_smoke_cmd`. Corpus validated offline via `python -m veloeval.validate_corpus`.
- **S3**: T9 split into T9a (subprocess + capture) and T9b (parser + attribution).
- **S4**: Added `NEEDS_CLARIFICATION` verdict.
- **S5**: `expected_gates` now scored (extracted from `tool_use` events whose name matches a documented gate set).
- **S6**: Added `sequence_no` to PK.
- **S7**: Verdict matrix reconciled. Persona missing → `CORPUS_ERROR` (PRD updated by reference).
- **S8**: Optional corpus fields are `Optional[...]`; SKIP at runtime.
- **S9**: Artifact corpus split into two entry types: `calibration` (fixture-anchored) and `generation` (live).
- **M1–M10** applied (per-file coverage, exit code 2 doc, model env var, filter syntax, stderr tail, secrets, gitignore, naming, fail_reason enum).

## Decisions

| # | Decision | Rationale |
|---|---|---|
| D1 | Plain Python harness; no Inspect for v1. Shared scaffolding in `src/veloeval/`; three suite entrypoints (`routing.py`, `artifacts.py`, `e2e.py`) share dataset loader, runner, DB writer, summary printer. | Three suites with subprocess + tempdir + golden-test invocation don't fit Inspect's Solver/Scorer cleanly. SQLite double-write coupled to Inspect record schema is fragile. Re-evaluate at >100 prompts. |
| D2 | Velo invoked as `claude -p <prompt> --output-format stream-json --verbose --permission-mode acceptEdits --plugin-dir <live_velo_path> --bare --add-dir <cwd>` headless subprocess. Live path discovered from a one-shot `init`-only probe at harness startup. | `--plugin velo` does not exist; auto-loaded plugins come from the user environment. `stream-json` requires `--verbose` with `-p`. `--bare` neutralises the user's other plugins/MCP for hermeticity. Live path comes from probing the `init` event, not from a hard-coded cache dir. |
| D3 | Single SQLite DB `runs/results.db`, one row per (run_id, suite, prompt_id, agent_name, sequence_no). Schema shared across suites. | One query surface. Per-agent rows make US-8 cost table a `GROUP BY` away. WAL handles concurrent runs. `sequence_no` allows the same agent invoked multiple times in one prompt. |
| D4 | LLM judge returns strict JSON `{dimensions:[{name,score,rationale}], overall}`; one retry on parse failure, then `JUDGE_ERROR`. Prompt parameterised per `artifact_kind` (`prd`, `edd`, `code_review`, `code_patch`). `judge_prompt_version` recorded. | PRD requires per-dimension scores. Strict JSON + temp=0 maximally reproducible. Per-kind prompt avoids one-size-fits-all dilution; version column tracks drift. |
| D5 | Corpus is YAML, one file per axis. Pydantic v2 models validate at load time. Optional fields are `Optional[...]` so SKIP cases load cleanly. Offline validator: `python -m veloeval.validate_corpus`. | Human-authorable; per-axis files stay <200 lines; offline validation lets corpus authors iterate without firing subprocess. |
| D6 | Persona files resolved via `PERSONA_ROOT = init_event.plugins["velo"].path`; `PERSONA_MAP` pinned to actual files in that plugin's `agents/`+`skills/`. Drift = warning, not failure. | Live path is authoritative. Map reconciled against the live plugin (filenames verified). Drift is informational so a renamed persona surfaces but doesn't block scoring. |
| D7 | E2E seed repos copied via `shutil.copytree` from `corpus/seeds/<seed_id>/` into `tempfile.mkdtemp()`; `subprocess.run(argv, timeout=...)` (no `shell=True`); cleanup in `finally`; post-run `git diff` captured as artifact. | Local seeds = deterministic offline. argv-only = no command injection. `git diff` = the only ground-truth artifact when edits land in-place via `acceptEdits`. |
| D8 | Per-agent metrics via streaming attribution: tail `stream-json` line-by-line; for each `assistant` event accumulate `usage` into the bucket of the *nearest enclosing Task tool* (resolved via `parent_tool_use_id` chain); bucket key is the Task tool's `subagent_type`. Aggregate `result` event reconciled vs sum of buckets (rounding tolerance). Nested Task spawns: bucket attributed to the deepest enclosing Task. | The CLI does not emit per-agent rollups. Streaming is the only contract-stable attribution. Reconciliation against the aggregate catches parser drift early. |

## Repo Layout

```
velo-eval/
  pyproject.toml              # uv/pip; ruff+mypy; coverage overrides
  .gitignore                  # runs/, *.tmp, *.diff, .venv
  README.md
  routing.py                  # entrypoint
  artifacts.py                # entrypoint
  e2e.py                      # entrypoint
  src/veloeval/
    __init__.py
    db.py                     # SQLite (WAL) schema + writers
    plugin.py                 # subprocess invoker (T9a) + parser (T9b)
    judge.py                  # Anthropic judge + per-kind prompts
    corpus.py                 # YAML + Pydantic
    persona.py                # path resolver (dynamic) + SHA-256
    metrics.py                # streaming attribution aggregator
    cli.py                    # shared flags + summary
    errors.py                 # verdict + fail_reason enums
    validate_corpus.py        # offline validator (python -m)
    suites/
      routing.py
      artifacts.py
      e2e.py
  corpus/
    routing.yaml
    artifacts.yaml            # calibration + generation entries
    e2e.yaml
    fixtures/<artifact>.md    # calibration anchors
    seeds/<seed_id>/
  runs/                       # gitignored
    results.db
    diffs/<run_id>/<prompt_id>.diff
    raw/<run_id>/<prompt_id>.jsonl
  tests/
    fixtures/recorded_events_velo_new.jsonl   # T0 output
    fixtures/recorded_events_velo_yo.jsonl
    fixtures/recorded_events_velo_task.jsonl
    test_*.py
```

## Velo Plugin Invocation (T9a)

```python
# src/veloeval/plugin.py
def discover_velo_path() -> Path:
    """Probe init event to learn live plugin path. Fail loud if velo missing."""
    proc = subprocess.run(
        ["claude", "-p", "noop", "--output-format", "stream-json", "--verbose",
         "--max-turns", "0"],
        capture_output=True, text=True, timeout=30)
    for line in proc.stdout.splitlines():
        ev = json.loads(line)
        if ev.get("type") == "system" and ev.get("subtype") == "init":
            for p in ev.get("plugins", []):
                if p["name"] == "velo":
                    return Path(p["path"])
    raise PluginNotFoundError("velo plugin not in init event")

def invoke_velo(prompt: str, *, cwd: Path, timeout_s: int,
                velo_path: Path, raw_log: Path) -> RawCapture:
    cmd = ["claude", "-p", prompt,
           "--output-format", "stream-json", "--verbose",
           "--permission-mode", "acceptEdits",
           "--plugin-dir", str(velo_path),
           "--bare", "--add-dir", str(cwd)]
    with raw_log.open("w") as f:
        proc = subprocess.run(cmd, cwd=cwd, timeout=timeout_s,
                              capture_output=True, text=True)
        f.write(proc.stdout)
    return RawCapture(stdout=proc.stdout, stderr=proc.stderr,
                      returncode=proc.returncode)
```

Smoke test (run once at harness startup): assert `init.plugins[].name` contains `velo` before any corpus prompt fires.

## Event Parser & Per-Agent Attribution (T9b, D8)

```python
# Algorithm:
# 1. Parse stream-json line-by-line into typed events.
# 2. Maintain stack: tool_use_id -> {subagent_type, parent_tool_use_id}.
# 3. For each `assistant` event: walk parent_tool_use_id chain to find
#    nearest Task tool; attribute event.usage to that subagent_type bucket.
#    If no Task ancestor: bucket = "_root_".
# 4. selected_skill: first SlashCommand or Skill tool name in stream.
# 5. agents_invoked: ordered list of Task subagent_type values seen.
# 6. expected_gates scoring: gates extracted from tool_use names whose
#    canonical form matches the documented gate vocabulary
#    (e.g. "edd-approval", "spec-approval"); subset match against expected.
# 7. Reconcile sum(buckets.usage) vs result.usage; |delta| > 5% logs warning.
# 8. Detect NEEDS_CLARIFICATION:
#    - stop_reason == "end_turn" with last assistant message ending in `?`, OR
#    - subprocess hit timeout AND no `result` event (interactive hang).
```

Parser is fully unit-testable against `tests/fixtures/recorded_events_velo_*.jsonl` (T0 deliverables). T9b has no live subprocess dependency.

## Routing Suite (re-scoped per C3)

Routing measures **Velo's internal routing**, not Claude Code's intent classification.

- Corpus prompt invokes the actual skill: `/velo:new <prompt body>` (or `yo`/`task`).
- Scorer checks (1) `agents_invoked` ⊇ `expected_agents`, (2) `gates_seen` ⊇ `expected_gates`.
- `expected_skill` retained for sanity (must match the slash command in the prompt; would only mismatch if Velo's skill body re-routes).
- Adversarial / ambiguous prompts now test the skill body's branching logic (e.g. PM clarification gate inside `/velo:new`).

## Artifact Suite (split per S9)

```yaml
# corpus/artifacts.yaml
version: 1
entries:
  - kind: calibration       # fixture-anchored — judge calibration only
    id: a-pm-good-001
    agent: product-manager
    artifact_kind: prd
    fixture: fixtures/prd_good.md
    persona_path: skills/product-management.md
    rubric: [problem_clarity, story_quality, ac_completeness, scope_discipline]
    anchor: good             # expect overall >= 4
  - kind: generation        # live — evaluates Velo
    id: a-pm-gen-001
    agent: product-manager
    artifact_kind: prd
    prompt: "/velo:new Build a billing dashboard"
    persona_path: skills/product-management.md
    rubric: [problem_clarity, story_quality, ac_completeness, scope_discipline]
```

`calibration` rows feed only judge-drift tracking; `generation` rows count toward suite pass rate.

## E2E Suite (per C5, C6, S2)

```python
def run_brief(brief: BriefSpec, velo_path: Path) -> E2EResult:
    seed_src = Path("corpus") / brief.seed_repo
    if not seed_src.exists():
        return E2EResult(verdict="SKIP", fail_reason=None, reason="seed missing")
    if brief.golden_test_cmd is None:
        return E2EResult(verdict="SKIP", reason="no golden cmd")
    tmp = Path(tempfile.mkdtemp(prefix="veloeval-"))
    try:
        repo = tmp / "repo"
        shutil.copytree(seed_src, repo)
        subprocess.run(["git", "init", "-q"], cwd=repo, check=True)
        subprocess.run(["git", "add", "-A"], cwd=repo, check=True)
        subprocess.run(["git", "commit", "-qm", "seed"], cwd=repo, check=True)
        if brief.seed_smoke_cmd:
            sm = subprocess.run(brief.seed_smoke_cmd, cwd=repo, timeout=60)
            if sm.returncode != 0:
                return E2EResult(verdict="CORPUS_ERROR", reason="seed_smoke failed")
        capture = invoke_velo(brief.brief, cwd=repo, timeout_s=brief.timeout_s,
                              velo_path=velo_path, raw_log=...)
        diff = subprocess.run(["git", "diff", "HEAD"], cwd=repo,
                              capture_output=True, text=True).stdout
        if not diff.strip():
            return E2EResult(verdict="NO_CHANGES",
                             fail_reason="no_changes", diff="")
        result = subprocess.run(brief.golden_test_cmd,   # argv list[str]
                                cwd=repo, capture_output=True, text=True,
                                timeout=brief.timeout_s)
        verdict = "PASS" if result.returncode == 0 else "FAIL"
        fail_reason = None if verdict == "PASS" else "golden_test_red"
        tail = (result.stdout + "\n--STDERR--\n" + result.stderr).splitlines()[-20:]
        return E2EResult(verdict=verdict, fail_reason=fail_reason,
                         output_tail="\n".join(tail), diff=diff,
                         metrics=capture.metrics)
    except subprocess.TimeoutExpired:
        return E2EResult(verdict="TIMEOUT", fail_reason="golden_test_red")
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
```

`acceptEdits` is load-bearing: edits land in-place; `git diff` is the only artifact.

## LLM Judge

```python
JUDGE_PROMPTS: dict[str, str] = {
    "prd":         PRD_RUBRIC_PROMPT,
    "edd":         EDD_RUBRIC_PROMPT,
    "code_review": REVIEW_RUBRIC_PROMPT,
    "code_patch":  PATCH_RUBRIC_PROMPT,
}
JUDGE_PROMPT_VERSION = "2026-05-10"  # bump on any prompt edit

def score(artifact: str, persona: str, rubric: list[str],
          artifact_kind: str) -> JudgeResult:
    tmpl = JUDGE_PROMPTS[artifact_kind]
    for _ in range(2):
        resp = anthropic.messages.create(
            model=os.getenv("VELOEVAL_JUDGE_MODEL", "claude-opus-4-7"),
            temperature=0, max_tokens=1024,
            messages=[{"role":"user", "content": tmpl.format(
                persona=persona, rubric_json=json.dumps(rubric),
                artifact=artifact)}])
        try: return JudgeResult.model_validate_json(extract_json(resp))
        except (json.JSONDecodeError, ValidationError): continue
    raise JudgeError("Unparseable after 2 attempts")
```

Pass threshold: `overall >= 3.5`. Model pin via `VELOEVAL_JUDGE_MODEL` env (default `claude-opus-4-7`, dated 2026-05-10 — re-pin when newer model available).

## SQLite Schema

```sql
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;

CREATE TABLE IF NOT EXISTS runs (
  run_id TEXT PRIMARY KEY, suite TEXT NOT NULL,
  started_at TEXT NOT NULL, finished_at TEXT,
  git_sha TEXT, cc_version TEXT, judge_model TEXT,
  judge_prompt_version TEXT, notes TEXT
);

CREATE TABLE IF NOT EXISTS results (
  run_id TEXT NOT NULL, suite TEXT NOT NULL, prompt_id TEXT NOT NULL,
  agent_name TEXT NOT NULL DEFAULT '',
  sequence_no INTEGER NOT NULL DEFAULT 0,
  verdict TEXT NOT NULL,            -- PASS|FAIL|SKIP|TIMEOUT|CORPUS_ERROR|JUDGE_ERROR|NO_CHANGES|NEEDS_CLARIFICATION
  fail_reason TEXT,                 -- agent_error|golden_test_red|score_below_threshold|judge_error|no_changes|needs_clarification|NULL
  score REAL, expected TEXT, actual TEXT,
  wall_time_ms INTEGER, input_tokens INTEGER, output_tokens INTEGER,
  tool_calls INTEGER, cost_usd REAL,
  output_tail TEXT, diff_path TEXT, judge_json TEXT,
  persona_sha TEXT, artifact_kind TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (run_id, suite, prompt_id, agent_name, sequence_no),
  FOREIGN KEY (run_id) REFERENCES runs(run_id)
);
CREATE INDEX IF NOT EXISTS idx_results_query ON results(suite, prompt_id);
CREATE INDEX IF NOT EXISTS idx_results_agent ON results(agent_name, suite);
CREATE INDEX IF NOT EXISTS idx_results_persona ON results(agent_name, persona_sha);
```

Secrets policy: API keys never written to `notes`/`expected`/`actual`/`judge_json`. Validator scrubs `Bearer ...` / `sk-...` patterns before insert.

## Corpus Format (excerpt)

```yaml
# corpus/e2e.yaml
version: 1
briefs:
  - id: e-crud-001
    brief: "/velo:new Add a /healthz endpoint that returns 200 OK"
    seed_repo: "seeds/flask-skeleton"        # optional → SKIP if absent
    seed_smoke_cmd: ["python", "-c", "import app"]   # optional
    golden_test_cmd: ["pytest", "tests/test_healthz.py"]  # optional → SKIP
    timeout_s: 300
```

Pydantic: `seed_repo`, `seed_smoke_cmd`, `golden_test_cmd` are `Optional[...]`; SKIP at runtime when absent. Required: `id`, `brief`, `timeout_s`.

## Persona Resolution

```python
PERSONA_MAP = {
    "product-manager":       "agents/product-manager.md",
    "tech-lead":             "agents/tech-lead.md",
    "distinguished-engineer":"agents/distinguished-engineer.md",
    "be-engineer":           "agents/be-engineer.md",
    "be-reviewer":           "agents/be-reviewer.md",
    # extend as corpus grows; T7 fails load if a corpus row references a
    # key not in this map OR a file not on disk under the discovered root
}

def resolve(agent: str, root: Path) -> tuple[Path, str]:
    p = root / PERSONA_MAP[agent]
    if not p.exists(): raise CorpusError(f"Persona missing: {p}")
    return p, hashlib.sha256(p.read_bytes()).hexdigest()
```

`root` comes from `discover_velo_path()`. Drift = stderr warning; still scores.

## Verdict Matrix

| Verdict | Counts in denominator? | Exit code contribution | Where raised |
|---|---|---|---|
| PASS | yes | 0 | Scorer success |
| FAIL | yes | 1 | Scorer failure (mismatch / score<3.5 / test red / no_changes when expected) |
| NO_CHANGES | yes | 1 | E2E: `git diff` empty |
| TIMEOUT | yes | 2 | `subprocess.TimeoutExpired` |
| NEEDS_CLARIFICATION | yes | 2 | Agent asked question; no terminal `result` event |
| SKIP | no | 0 | Optional corpus field absent |
| CORPUS_ERROR | no | 2 | Persona missing, seed_smoke failed, validation failure |
| JUDGE_ERROR | no | 2 | Judge unparseable after retry |

Exit codes: `0` all PASS/SKIP, `1` any FAIL/NO_CHANGES, `2` infra issues (TIMEOUT/CORPUS_ERROR/JUDGE_ERROR/NEEDS_CLARIFICATION) without FAIL — "retry may help", `3` harness exception.

## CLI Surface

| Flag | Default | Effect |
|---|---|---|
| `--corpus PATH` | `corpus/<suite>.yaml` | Override corpus file |
| `--filter ID[,ID]` | none | Comma-separated **exact** prompt IDs (no globs) |
| `--db PATH` | `runs/results.db` | Override DB path |
| `--no-db` | false | Run without persisting |
| `--run-id ID` | autogen ULID | Override run_id |

Before execution, prints: `Selected: <N> case(s)`. Summary uses `wall_time_ms` internally; renders seconds in summary line.

```
ROUTING:   27/30 pass (90%)  avg_wall=4.2s  cost=$0.03
```

## Test Strategy

| Module | Approach | Coverage |
|---|---|---|
| `db.py` | tmpdir; round-trip; PK with sequence_no; WAL pragma | 85% |
| `corpus.py` | golden YAMLs; Optional vs required; validate_corpus CLI | 85% |
| `judge.py` | mock client; per-kind prompt; retry; JudgeError | 85% |
| `persona.py` | tmp files; hash stability; drift branch; PERSONA_MAP reconciliation | 85% |
| `plugin.py` (parser) | recorded fixtures from T0; skill detect, agent extract, gate extract, NEEDS_CLARIFICATION | **95%** |
| `metrics.py` | synthetic streams: nested Task, multi-invoke same agent, root-only, reconciliation tolerance | **95%** |
| Suites | `--filter <id>` against fixture corpus + mocked plugin/judge; assert each verdict | 85% |

Explicit verdict tests required: TIMEOUT (plugin), TIMEOUT (golden), SKIP (seed/cmd missing), CORPUS_ERROR (seed_smoke fail), JUDGE_ERROR (retry exhaustion), NO_CHANGES, NEEDS_CLARIFICATION, partial-commit on KeyboardInterrupt, concurrent WAL write, NULL cost aggregation.

## Python Project

- Python 3.11+. Deps: `anthropic`, `pydantic>=2`, `pyyaml`, `python-ulid`, `pytest`, `pytest-cov`, `ruff`, `mypy`. **Inspect dropped.**
- Lint: `ruff`. Type: `mypy --strict src/`. DB: stdlib `sqlite3`.
- Auth: `ANTHROPIC_API_KEY` (judge), Claude CLI auth (subprocess). Neither persisted to SQLite.
- `.gitignore`: `runs/`, `*.diff`, `.venv/`, `__pycache__/`, `*.tmp`.
