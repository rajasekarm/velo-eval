# EDD — Velo Hunt Eval on promptfoo

> Version: 4.0 — 2026-06-02
> Status: User-directed at approval gate — provider substrate moved Python → TS/JS (fully Node)

This is eval-infrastructure work, not a web API. "Endpoints/Data Models/Error Schema" are
replaced by the contracts that matter: the promptfoo config schema, the `claude -p` provider
contract, the assertion contract, and the removal manifest. **Hunt logic grounded in a real
`claude -p` Hunt run** (52s, ~$0.46, 6 turns, all 6 markers emitted in order).

**v4 substrate change only.** The DE-approved Hunt EVAL LOGIC is UNCHANGED: markers, the
`javascript` ordering assertion (D4), the F2 negative scenario, Contract 5 prompt shape, and the
proven `claude -p` argv (Contract 2) are untouched. Only the provider implementation moves to
TS/JS, and — since `evals/` (all Python) is deleted and nothing else consumes Python — the repo
goes FULLY NODE: `pyproject.toml` is deleted, replaced by `package.json` + `tsconfig.json`.
Verified assumption: the only non-`.venv` Python outside `evals/` lives under
`tests/framework|profiles` + the CLI test mirrors — all already in the Contract 4 removal set.
`dataset/seeds/*` are seed-app FIXTURES copied into temp repos and run by `claude -p`, NOT
linted/run by any repo toolchain — they need NO repo-level Python; do not re-add `pyproject.toml`
for them.

## Decisions

| # | Decision | Rationale |
|---|---|---|
| D1 | **Custom TS/JS provider via promptfoo's native JS provider hook** (a module at repo root referenced as `file://provider.mjs`), not built-in exec/script, not the Python provider. Use plain **`.mjs`** (zero build step), not `.ts`. | stream-json (JSONL) must be parsed/reduced to the string promptfoo asserts on; a shell one-liner cannot. A native JS provider gives robust JSONL parsing and Node-native timeout+kill (D6). `.mjs` over `.ts`: lowest ceremony — promptfoo loads `.mjs` directly with no `tsx`/build/`ts-node` indirection; type-checking is provided by JSDoc + `tsconfig.json checkJs` (T2) so we keep TS-grade checking without a compile step. (User-directed substrate; was Python in v1–v3.) |
| D2 | **Single non-interactive `claude -p` shot per scenario, driven by a fully-loaded prompt.** PROVEN: with all 3 CONTEXT signals pre-supplied + an explicit "proceed through the full hunt without asking clarifying questions" directive, Hunt auto-advanced VALIDATE→HYPOTHESIZE→INVESTIGATE→CONFIRM→HANDOFF in one shot ("All required CONTEXT is supplied … skip clarifying questions"). | The smoke test refuted the earlier assumption that Hunt would stall at a CONTEXT gate. The skip is conditional on prompt construction — so prompt shape is a HARD contract (Contract 5), not a nicety. Multi-turn driving stays out of scope (PRD non-goal). |
| D3 | **Provider returns the concatenated assistant-text transcript** — in JS: split stdout on `\n`, `JSON.parse` each line, collect events where `type==="assistant"` → `message.content[*].text`, join `\n`. Returns `{output}`. Not raw JSONL. | All structural markers appear in assistant prose, so the concatenated transcript is the correct assertable surface. ~15 lines of JS. Same output contract as the prior Python impl. |
| D4 | **Ordering verified by ONE `javascript` assertion** computing `indexOf` of each marker and asserting a strict `<` chain, not N separate `contains`. | promptfoo `contains`/`regex` check presence only, not order (US-2). A whole-transcript multiline regex is brittle against interleaved board re-renders. `indexOf(a) < indexOf(b) < …` with `-1` guard is explicit and debuggable. |
| D5 | **Hunt scenario = standalone planted-bug repo + fully-loaded symptom prompt.** Provider copies the seed fixture into a fresh temp dir, `git init` + commits per run, sets cwd there (resolves S1). Symptom passed as `vars.symptom`; test prefixes `/velo:hunt `. | Hunt Precondition #5 requires cwd to be a repo ROOT with clean history; `dataset/seeds/*` are tracked subdirs of velo-eval, so their git log/blame leak velo-eval history. A fresh `git init` per run is the pattern proven in the smoke test — cheap, hermetic, no new committed fixture repos to maintain. |
| D6 | **Timeout = test FAIL in Node**, NOT a shell `timeout` wrapper (no `timeout`/`gtimeout` on the macOS host). Use `child_process.spawn` with the `timeout` option; on timeout Node sends SIGTERM but the child may not exit promptly, so ALSO `child.kill('SIGKILL')` on the timeout/`error` event to guarantee reap. The provider CATCHES the timeout and RETURNS `{error:"TIMEOUT after Ns"}` (it must NOT throw/reject — a thrown provider error can be miscounted; a returned `{error}` is recorded by promptfoo as a NON-PASS) → non-zero `promptfoo eval` exit. | PRD US-6 mandates timeout as a hard fail. Returning `{error}` (not partial output, not a throw) prevents both a pass on a truncated transcript and a miscounted errored test. `timeoutSec` default 420 (smoke cap; one real run was 52s). |
| D7 | **No mocks; real `claude -p` + real Anthropic API** (US-7). Provider hard-fails fast with a clear diagnostic if `claude` is not on PATH or `ANTHROPIC_API_KEY` is unset. | PRD non-goal + repo memory (no mocks in eval suites). Missing-key/missing-binary must fail loudly, not skip (edge cases). |
| D8 | **`promptfooconfig.yaml` + `provider.mjs` at repo ROOT; `promptfoo` is a `package.json` devDependency (still runnable via `npx promptfoo eval`).** `evals/` AND `pyproject.toml` deleted ENTIRELY. | Establishes the drop-in-YAML pattern (PRD goal 3). Single Node runtime: deps + test runner declared in `package.json`, no Python toolchain. Surviving code is the JS provider + its JS unit tests. |
| D9 | **Plugin loads via the eval host's enabled `velo@local` marketplace, NOT `--plugin-dir`.** PROVEN: `/velo:hunt` resolved under `claude -p` with no `--plugin-dir` (host `~/.claude/settings.json` has `"velo@local": true`). ENVIRONMENTAL PRECONDITION verified by a preflight against `claude plugin list`. T0 CAPTURES the real `claude plugin list` output format in the actual env and the preflight match is derived from that observed format (not an assumed grep). On preflight failure the diagnostic PRINTS the actual `claude plugin list` output so format drift is debuggable, never a silent "plugin not enabled." `VELOEVAL_PLUGIN_ROOT` NOT needed for resolution. | Matches solver.py's proven baseline. Resolves DE-C2. The earlier hardcoded `grep 'velo@local.*enabled'` was format-brittle (M-new-2); grounding the match in T0's captured output prevents a silent generic `claude -p` with no `/velo:hunt`. |

## Contract 1 — promptfooconfig.yaml schema

> **MERGE-BUG WARNING (verified live):** promptfoo MERGES `defaultTest.assert` into per-test
> `assert` — do NOT put the shared positive assertions in `defaultTest` or the negative test
> inherits them (and fails — an ABANDON run never emits the confirm/handoff markers). Use a YAML
> anchor on the positive tests instead. `defaultTest` holds ONLY `options`.

The 6 shared positive assertions (Contract 3 + D4 ordering) are defined ONCE as a YAML anchor
`&positive_asserts` on positive test 1 and reused via `*positive_asserts` on positive tests 2 and 3.
The negative test (S4) supplies its OWN per-test `assert` (a liveness `contains` + two
`not-contains`) and does NOT reference the anchor.

```yaml
description: string
providers:
  - id: string                      # "file://provider.mjs" (native JS provider hook, D1)
    label: string
    config: { claudeBin: string, timeoutSec: number }   # "claude", 420
defaultTest:
  options: { provider: string }     # reuse above id — NO assert here (merge-bug, see warning)
tests:
  # ── Positive test 1 — DEFINES the shared-assert anchor ──
  - description: string
    vars: { symptom: string, seedDir: string }   # seedDir under dataset/seeds/<skel>
    assert: &positive_asserts       # the 6 positive assertions (Contract 3 + D4)
      - type: javascript            # ordering
        value: string
      - type: contains
        value: "### Hunt board"
      - type: contains
        value: "Counters:"
      - type: contains
        value: "**Root cause confirmed.**"   # BOLD literal (Contract 3)
      - type: regex                 # Location/Mechanism/Trigger triple
        value: string
      - type: regex                 # handoff brief triple
        value: string
  # ── Positive tests 2 & 3 — REUSE the anchor ──
  - description: string
    vars: { symptom: string, seedDir: string }
    assert: *positive_asserts
  - description: string
    vars: { symptom: string, seedDir: string }
    assert: *positive_asserts
  # ── Negative scenario (S4) — OWN assert, no anchor ref (see Contract 3) ──
  - description: string
    vars: { symptom: string, seedDir: string }
    assert:                         # liveness + absence-of-markers
      - type: contains
        value: "Hunt mode"          # liveness: proves Hunt engaged (no vacuous pass)
      - type: not-contains
        value: "**Root cause confirmed.**"
      - type: not-contains
        value: "> Root cause:"
```

Env consumed: `ANTHROPIC_API_KEY` (required). `VELOEVAL_PLUGIN_ROOT` optional/unused for resolution.

## Contract 2 — `claude -p` provider (`provider.mjs`) — PROVEN argv (UNCHANGED)

**JS provider entry shape** (promptfoo native hook, D1): `provider.mjs` exports a class (or
factory) with an `id()` method and `async callApi(prompt, context)` returning `{output}` on
success or `{error}` on failure. `prompt` = `/velo:hunt ` + `vars.symptom`; `context.vars.seedDir`
selects the fixture. Config (`claudeBin`, `timeoutSec`) arrives via the constructor `options`.
`promptfooconfig.yaml` references it as `file://provider.mjs` (Contract 1).

```
argv = [ claudeBin, "-p", <prompt>,
         "--output-format", "stream-json", "--verbose",
         "--allowedTools",
         "Read,Glob,Grep,Bash(git log:*),Bash(git blame:*),Bash(ls:*)" ]
cwd   = <fresh temp dir: copy of seedDir, git init + commit>   # D5, resolves S1 (Node fs + git)
stdin = none (prompt passed as -p arg)
env   = allowlist { PATH, HOME, TMPDIR, TERM, LANG, LC_ALL, ANTHROPIC_API_KEY }
timeout = options.timeoutSec  (Node spawn timeout + SIGKILL on timeout — D6)
```

- NO `--plugin-dir` (D9). NO `--permission-mode` (read-only tools only; resolves S2 — matches
  solver.py which documents permission-mode is deliberately never used).
- `--allowedTools` note (M-new-1): `Bash(ls:*)` is KEPT because the live smoke run actually
  invoked it (observed tool calls: Read, Glob, `Bash(ls)`, Read, `Bash(git log + git blame)`);
  `Bash(cat:*)` was DROPPED (never observed, redundant with Read). This set diverges from
  hunt.md's declared D9 allowlist (git log/blame only) because the real run exercised `ls`; T0
  confirms this is the minimal working set.
- prompt = `/velo:hunt ` + `vars.symptom` (the fully-loaded symptom — Contract 5).
- stdout is stream-json JSONL. Provider splits on `\n`, `JSON.parse`s each line; for
  `type==="assistant"` events, concatenates `message.content[*].text`. Returns `{output:"<transcript>"}`.
- Timeout → `{error:"TIMEOUT after <N>s"}` (returned, not thrown — D6). Missing `claude` (spawn
  ENOENT) / missing `ANTHROPIC_API_KEY` → `{error:"<diagnostic>"}`. Non-zero exit, no assistant
  text → `{error:"no assistant output (exit <code>)"}`.

## Contract 3 — assertion contract (markers verified live, in order)

| Phase | Marker (verbatim) |
|---|---|
| HYPOTHESIZE | `### Hunt board` then `Counters:` |
| CONFIRM | `**Root cause confirmed.**` (BOLD — not bare) |
| CONFIRM triple | `Location:` … `Mechanism:` … `Trigger conditions:` |
| HANDOFF | `> Root cause:` / `> Fix approach:` / `> Verifying test:` |

Ordering assertion (`javascript`, single, positive scenarios):
```
const t = output;
const order = ["### Hunt board", "**Root cause confirmed.**", "> Root cause:"];
let prev = -1;
for (const m of order){ const i = t.indexOf(m); if (i < 0 || i <= prev) return false; prev = i; }
return true;
```
Triple regexes use multiline `[\s\S]*?` between verbatim labels. Markers are STRUCTURAL headers,
so a phase word quoted in user content cannot satisfy `### Hunt board` / `**Root cause confirmed.**`.

**Negative scenario (S4):** the ONLY auto (non-user-gated) path to ABANDON in hunt.md is **F2 —
"user cannot reproduce AND no logs available," a CONTEXT-state exit.** An unresolvable-but-
reproducible symptom does NOT auto-abandon — it loops in INVESTIGATE to the 15-step F1 cap, fires
a STALLED `ask-options` gate, and WAITS for the user; a single non-interactive shot just stops at
that gate (a stall, not ABANDON). So the negative `vars.symptom` MUST hit the proven F2 path:
**state that the bug CANNOT be reproduced and that NO logs/evidence are available** → CONTEXT
exits to ABANDON without a user gate. The test does NOT receive the positive assertions: because
promptfoo MERGES `defaultTest.assert` into every test (verified live — it does NOT replace), the
shared positive assertions are NOT placed in `defaultTest` but on the positive tests via the
`&positive_asserts` anchor (Contract 1); the negative test simply does not reference that anchor,
so it carries ONLY its own per-test `assert`:
`{type: contains, value: "Hunt mode"}` (LIVENESS — proves Hunt actually engaged, so the
not-contains below cannot pass vacuously on a crash/empty output),
`{type: not-contains, value: "**Root cause confirmed.**"}`, and
`{type: not-contains, value: "> Root cause:"}` — the two not-contains hold whether the terminal is
ABANDON or a stall, since neither produces the confirm/handoff markers. T0-neg empirically verifies
the F2 auto-ABANDON terminal before T9 builds on it. The non-zero-exit proof rests on **positive
assertions failing because the confirm/handoff markers are absent** — accurate regardless of the
exact terminal state; we do NOT overclaim that ABANDON is reached in the broken case.

## Contract 4 — removal manifest

Delete (decisive — fully Node, no Python remains): `evals/` ENTIRELY (incl. `__init__.py`,
`cli.py`, `__main__.py`, `conftest.py`, `pytest.ini`, `framework/`, `profiles/`, `suites/`);
`tests/framework/`, `tests/profiles/`, `tests/test_cli_unit.py`, `tests/test_cli_integration.py`,
`tests/__init__.py` (whole Python `tests/` tree); **`pyproject.toml`** (no Python toolchain — no
pytest/ruff/mypy, no Python deps); stray `velo_eval.db`, `logs/`. `evals/pytest.ini` is removed
with `evals/`; there is no root `pytest.ini`.

New files (root): `promptfooconfig.yaml`; `provider.mjs`; `package.json` (declares `promptfoo` as a
devDependency + the JS test runner; no Python); `tsconfig.json` (`checkJs:true` so the `.mjs` +
JSDoc type-checks without a build step); a lockfile (`package-lock.json`). Provider unit tests:
`provider.test.mjs` (colocated at root — the node:test convention; mocks allowed, unit tier only;
MUST NOT be pulled into the live-API run). **Test runner: node:test** (`node --test`) — zero extra
dependency, ships with node>=18, sufficient for the provider's small unit surface (stream-json
parse, transcript concat, timeout→error mapping, missing-binary/key diagnostics, git-init helper);
vitest would add a dep for no gain here.

## Contract 5 — scenario prompt contract (load-bearing — D2/D5)

Every POSITIVE `vars.symptom` MUST embed all four, or Hunt stalls at a CONTEXT gate:
1. Symptom (error / observed wrong output) — specific enough to hit classifier branch 1.
2. Repro steps.
3. What was already tried.
4. Suspected file/area + the explicit directive: *"proceed through the full hunt without asking
   clarifying questions."*
**Negative variant (S4):** instead of the four above, the negative `vars.symptom` states the bug
CANNOT be reproduced and NO logs/evidence exist — the proven F2 auto-ABANDON path (Contract 3).
It deliberately omits repro steps so CONTEXT exits to ABANDON rather than confirming.
