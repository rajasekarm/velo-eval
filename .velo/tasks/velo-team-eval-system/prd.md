# PRD — Velo Team Eval System

## Problem Statement

The Velo engineering team (PM, TL, DE, engineers, reviewers) operates through
Claude Code skills (`/velo:yo`, `/velo:new`, `/velo:task`). There is no
systematic way to measure whether routing decisions are correct, agent artifacts
meet persona standards, end-to-end briefs produce working code, or runs are
cost-efficient. Without evals, regressions in any of these axes are invisible
until a developer notices a bad output manually.

## Goals

- Provide a repeatable, locally-runnable eval harness across four axes:
  routing correctness, artifact quality, end-to-end task success, and
  cost/latency instrumentation.
- Produce per-run SQLite records so trends are trackable without a dashboard.
- Give developers a clear pass/fail signal and a scored breakdown after any run.
- Bootstrap with 30 synthetic prompts covering all axes and corpus categories.

## Non-Goals

- No UI dashboard or SaaS integration (Braintrust, Promptfoo explicitly out).
- No mining of historical session logs.
- No modifications to the Velo plugin itself.
- No CI gate enforcement (eval is informational, not a merge blocker — yet).
- No multi-judge consensus; single LLM judge at temperature=0 is sufficient v1.

---

## User Stories

### Axis 1 — Routing Correctness (`routing.py`)

**US-1: Developer validates skill selection**
Given a prompt from the routing corpus, when I run `routing.py`, then for each
prompt the harness invokes the Velo router and records which skill was selected.
Pass = selected skill matches the `expected_skill` annotation on that prompt.
Fail = mismatch. Score = % correct across corpus.

Acceptance criteria:
- Each corpus prompt carries: `expected_skill`, `expected_agents` (list),
  optional `expected_gates` (list).
- Skill selection is exact-match; agent set scoring is lenient (expected is a
  subset of actual).
- Output table shows: prompt_id, expected, actual, pass/fail, latency_ms.

**US-2: Developer sees aggregate routing accuracy**
After a routing run, the developer reads a summary line:
`Routing accuracy: 27/30 (90%) — 3 failures listed below`.
Failures print prompt_id, expected_skill, actual_skill.

---

### Axis 2 — Artifact Quality (`artifacts.py`)

**US-3: Developer scores a PM artifact against persona**
Given a PRD produced by the PM agent, when I run `artifacts.py --agent pm`,
then the LLM judge loads `skills/product-management.md` (persona file),
evaluates the PRD on a 1–5 rubric across: problem clarity, story quality,
acceptance criteria completeness, scope discipline.
Pass = mean score >= 3.5. Output includes per-dimension scores + one-line
judge rationale per dimension.

**US-4: Developer scores any agent's artifact**
`artifacts.py` accepts `--agent <pm|tl|de|engineer|reviewer>`, loads the
corresponding persona file, and applies a persona-appropriate rubric.
Each agent's rubric dimensions are defined in the corpus alongside the
expected artifact type.

**US-5: Persona file changes are flagged**
Each run stores a SHA-256 hash of the persona file used. If a re-run detects
the hash has changed since the last run for the same agent, the CLI prints:
`Warning: persona file changed since last run — scores are not directly
comparable`. This prevents silent rubric drift.

---

### Axis 3 — End-to-End Task Success (`e2e.py`)

**US-6: Developer validates a full brief produces passing code**
Given a brief + seed repo, when I run `e2e.py`, then the harness invokes
`/velo:new`, captures the generated code, applies it to the seed repo, and
runs the golden test suite. Pass = all golden tests green. Fail = any test
red or execution error.

Acceptance criteria:
- Each e2e corpus entry defines: `brief` (text), `seed_repo` (path or git
  URL), `golden_test_cmd` (shell command, exit 0 = pass).
- The harness isolates each run in a temp directory; seed repo is copied fresh
  per run.
- If `seed_repo` is missing or `golden_test_cmd` is missing, the suite emits
  `SKIP` with a clear message — not an opaque error.
- Timeout per e2e case: 5 minutes. Timeout = FAIL with reason logged.

**US-7: Developer reads a clear e2e result**
After an e2e run, output shows: brief_id, verdict (PASS/FAIL/SKIP/TIMEOUT),
test output tail (last 20 lines), wall_time_s, total_tokens, total_cost_usd.

---

### Axis 4 — Cost/Latency Instrumentation (all suites)

**US-8: Developer reads per-agent cost breakdown**
Every run (routing, artifacts, e2e) writes a record to SQLite with:
`run_id, suite, prompt_id, agent_name, wall_time_ms, input_tokens,
output_tokens, tool_calls, cost_usd, timestamp`.
After any suite run, the CLI prints an aggregate cost table grouped by agent.
Each agent must emit a structured timing record keyed by `agent_name + run_id`
at execution end.

---

## Prioritisation

### Must-Have (v1)
- US-1, US-2: Routing correctness scoring with corpus annotations.
- US-3, US-4: Artifact quality scoring via LLM judge, all five agents.
- US-6, US-7: E2E pass/fail with golden test execution.
- US-8: Per-run SQLite cost/latency records.
- 30-prompt synthetic corpus covering all categories below.

### Nice-to-Have (v2+)
- US-5: Persona-hash drift detection (low effort, high value — promote to v1
  if implementation is trivial).
- Baseline locking: store a "blessed" run result and alert on score regression
  > 10% in a subsequent run.
- `--agent` filter to run a single axis without re-running all suites.
- Human-authored real-session prompts added to corpus organically.

---

## Corpus Authoring Guidelines

The bootstrap corpus must contain exactly 30 prompts distributed as follows:

**Routing suite (10 prompts)**
Categories to cover (2–3 prompts each):
- Clear `/velo:new` triggers (feature brief with seed repo)
- Clear `/velo:yo` triggers (open-ended advisory questions)
- Clear `/velo:task` triggers (task delegation with assignees)
- Ambiguous prompts that require gate reasoning (e.g., missing brief fields)
- Adversarial prompts (e.g., `/velo:new` phrasing but advisory intent)

Each prompt must include: `expected_skill`, `expected_agents` (list),
rationale (1 sentence explaining the correct answer).

**Artifact suite (10 prompts — 2 per agent)**
One known-good artifact (score >= 4 expected) and one known-bad artifact
(score <= 2 expected) per agent. The known-bad artifact must have a
documented deficiency (e.g., "missing acceptance criteria", "no out-of-scope
section"). This creates anchor points to detect judge score drift across runs.

**E2E suite (10 briefs)**
Categories:
- Simple CRUD feature on a minimal Python/Node seed repo (4 briefs)
- Feature requiring a new file + test (3 briefs)
- Feature requiring multi-file changes (2 briefs)
- Brief with intentional ambiguity to test PM clarification gate (1 brief)

Each seed repo must contain: a `README.md`, a runnable test suite
(`pytest` or `jest`), and a `golden_tests/` directory with the pass criteria.

---

## Reporting Shape

A developer reads results by running one command per suite:
```
python routing.py          # prints table + aggregate accuracy
python artifacts.py        # prints per-agent score table
python e2e.py              # prints per-brief verdict table
```

Each command also writes to `runs/results.db` (SQLite). No HTML, no server.

A run summary always ends with one line per suite:
```
ROUTING:   27/30 pass  (90%)   avg_latency=4.2s   cost=$0.03
ARTIFACTS: 8/10 pass   (80%)   avg_score=3.8/5    cost=$0.12
E2E:       6/10 pass   (60%)   avg_wall=142s      cost=$1.40
```

---

## Edge Cases

- Persona file missing at judge time: abort with clear error, do not score.
- Seed repo path does not exist: emit SKIP, log reason, continue suite.
- Golden test command exits non-zero on a clean seed (broken corpus entry):
  flag as CORPUS_ERROR, do not count as a FAIL against the system under test.
- LLM judge returns unparseable score (not 1–5 int): retry once, then mark as
  JUDGE_ERROR and exclude from aggregate.
- Run interrupted mid-suite: partial results are still committed to SQLite;
  re-run is additive (new run_id, does not overwrite).
- Two concurrent suite runs: each gets its own `run_id`; SQLite writes are
  serialised via WAL mode — no corruption risk.
- Cost fields missing (API did not return usage): store NULL, log warning;
  aggregate skips NULL rows with a note.

---

## Dependencies

- Inspect (UK AISI, Python, OSS) — eval harness runtime.
- SQLite (stdlib) — run metric storage; WAL mode enabled.
- Velo plugin skills (`/velo:yo`, `/velo:new`, `/velo:task`) — system under
  test; must be callable from Python subprocess or Inspect task wrapper.
- Persona skill files (e.g., `skills/product-management.md`) — rubric source
  for artifact scoring; paths must be resolvable relative to repo root.
- An LLM judge model accessible via the Anthropic API — used for artifact
  scoring; temperature=0, single call per artifact.
- Seed repos for e2e suite — either local paths or git URLs; harness clones
  into temp dirs per run.
