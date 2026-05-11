# velo-eval

Automated evaluation system for the Velo Claude plugin. Measures tool-routing accuracy, artifact quality, and end-to-end conversation fidelity against a curated scenario dataset.

Engineering design: `.velo/tasks/velo-team-eval-system/engineering-design-doc.md`

## Architecture

velo-eval is a subprocess-based harness that runs the real Velo plugin via `claude -p`, captures the stream-json event log, and scores three orthogonal axes (routing accuracy, artifact quality, end-to-end code changes) against a YAML dataset.

```mermaid
flowchart TB
    subgraph Inputs["Inputs (dataset/)"]
        R[routing.yaml]
        A[artifacts.yaml]
        E[e2e.yaml]
        F[fixtures/<br/>known-good/bad anchors]
        S[seeds/<br/>minimal repos for briefs]
    end

    subgraph Entrypoints["Entrypoints (repo root)"]
        RP[routing.py]
        AP[artifacts.py]
        EP[e2e.py]
    end

    subgraph Core["Core library (src/veloeval/)"]
        CO[dataset.py<br/>Pydantic v2 loader + validate_dataset]
        PE[persona.py<br/>resolve agents/*.md + SHA-256]
        PL[plugin.py<br/>discover_velo_path + invoke_velo]
        ME[metrics.py<br/>walk parent_tool_use_id, attribute tokens]
        JU[judge.py<br/>Anthropic API rubric per artifact_kind]
        SU["suites/<br/>routing / artifacts / e2e"]
        DB[db.py<br/>SQLite WAL]
    end

    subgraph SUT["System under test"]
        CLI["claude -p --plugin-dir &lt;velo&gt; --bare<br/>--output-format stream-json<br/>(real Velo plugin)"]
    end

    subgraph Outputs["Outputs (runs/)"]
        RES[results.db<br/>row per run_id, suite, prompt_id,<br/>agent_name, sequence_no]
        RAW[raw/*.jsonl<br/>event streams]
        DIF[diffs/*.diff<br/>e2e only]
    end

    R --> RP
    A --> AP
    E --> EP
    F --> AP
    S --> EP

    RP --> SU
    AP --> SU
    EP --> SU

    CO --> SU
    SU --> PE
    PE --> PL
    PL --> CLI
    CLI -->|stream-json| ME
    ME --> SU
    SU -->|artifacts| JU
    SU -->|e2e: git diff + golden_test_cmd| Outputs
    JU --> SU
    SU --> DB
    DB --> RES
    ME --> RAW
```

### What is tested

| Suite | What it measures | Ground truth | Scoring |
|---|---|---|---|
| Routing | Did skill-body dispatch invoke the right agents and emit the right gates? | `expected_agents` / `expected_gates` in dataset | Set containment over event stream (`agents_invoked ⊇ expected`) |
| Artifacts | Are produced PRDs / EDDs / code reviews / code patches any good? | Rubric per `artifact_kind` + fixture anchors | LLM judge, strict JSON, pass if `overall >= 3.5`. Calibration rows track judge drift separately from generation rows. |
| E2E | Does Velo land working code end-to-end? | Seed repo + `golden_test_cmd` | Apply edits in tempdir, run cmd, exit code is verdict. |

### How to test

1. Load and validate dataset (Pydantic) — reconcile persona references against the live plugin.
2. Discover Velo plugin path (probe one-shot `claude init` event).
3. For each prompt: suite calls `invoke_velo()` → spawns `claude -p ... --plugin-dir <velo> --bare --add-dir <cwd> --output-format stream-json --permission-mode acceptEdits`.
4. Capture stdout JSONL stream → `runs/raw/<run>/<prompt>.jsonl`.
5. Parse (`metrics.py`) — walk `parent_tool_use_id` chains; attribute tokens to spawning Task's `subagent_type`; extract `agents_invoked`, `gates_seen`, `NEEDS_CLARIFICATION`.
6. Score (suite-specific): routing = stream check; artifacts = `judge.py`; e2e = `git diff` + `golden_test_cmd` exit code.
7. Persist one row per (`run_id`, `suite`, `prompt_id`, `agent_name`, `sequence_no`) in SQLite, exit code per verdict matrix.

### Key things to know

- The plugin under test is the real installed Velo plugin, not a mock.
- Per-agent cost attribution is parser-derived from the `parent_tool_use_id` graph in the stream — there is no Claude API that gives "tokens by sub-agent".
- Judge ↔ subject model overlap is the trust boundary (same model runs Velo and judges its outputs). Calibration rows in `artifacts.yaml` are load-bearing — they're the only thing pinning judge drift.
- Stream-json is a private contract with the Claude CLI; upstream format changes will break `metrics.py`.

## Running tests

```bash
# Install package with dev deps
pip install -e ".[dev]"

# Run all tests
pytest

# Lint
ruff check .

# Type-check
mypy src/veloeval
```

## Eval suites

Once implemented (T13–T15), run individual suites via the entrypoints at the repo root:

```bash
python routing.py
python artifacts.py
python e2e.py
```
