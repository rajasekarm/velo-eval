# Task Breakdown

> v4 — user-directed at approval gate: provider substrate Python → TS/JS, repo goes fully Node.
> Hunt eval logic (markers, ordering, F2 negative, Contract 5, proven argv) UNCHANGED.

Owners: infra-engineer (toolchain/build/removal/preflight), be-engineer (provider logic +
scenario authoring + planted bugs), automation-engineer (assertions + smoke + full-suite
verification). No db/fe work in this eval-infra task. Max 15 tasks. **Substrate: Node only —
`package.json`/`tsconfig.json`, `provider.mjs`, node:test; no Python.**

| # | Task | Owner | Depends On |
|---|---|---|---|
| T0 | **Task-zero POSITIVE smoke (EARLY):** one real `claude -p` Hunt shot against a planted-bug temp repo using the PROVEN argv (Contract 2), fully-loaded prompt (Contract 5). Confirm all 6 markers print IN ORDER. ALSO capture the real `claude plugin list` output format in the actual env (feeds T5/D9 preflight match — M-new-2) and confirm `velo@local` enabled. Confirm the minimal `--allowedTools` set works (M-new-1). Gates the bulk build — de-risks D2/D5/D9. | automation-engineer | — |
| T0-neg | **Task-zero NEGATIVE smoke (EARLY):** one real `claude -p` Hunt shot whose prompt states the bug CANNOT be reproduced and NO logs/evidence exist (proven F2 auto-ABANDON path). Empirically confirm the run reaches the ABANDON terminal (or at minimum that `**Root cause confirmed.**` / `> Root cause:` are ABSENT) in a single non-interactive shot — verifies the negative terminal before T9 builds on it (S-new-1). | automation-engineer | — |
| T1 | Delete custom harness + ALL Python: `evals/` ENTIRELY (incl. `__init__.py`, `cli.py`, `__main__.py`, `conftest.py`, `pytest.ini`, `framework/`, `profiles/`, `suites/`); the whole Python `tests/` tree (`tests/framework/`, `tests/profiles/`, `tests/test_cli_unit.py`, `tests/test_cli_integration.py`, `tests/__init__.py`); **`pyproject.toml`**; stray `velo_eval.db`, `logs/` (Contract 4). | infra-engineer | — |
| T2 | Add Node toolchain (replaces the deleted `pyproject.toml`): `package.json` declaring `promptfoo` as a devDependency + node:test as the test runner (no Python deps); `tsconfig.json` with `checkJs:true` (type-check `.mjs` + JSDoc, no build step); generate the lockfile (`npm install`). | infra-engineer | T1 |
| T3 | README: Node-only setup — node>=18, npm, `npx promptfoo eval` from repo root (NO Python); `ANTHROPIC_API_KEY`; the `velo@local` enabled-plugin environmental precondition (D9) + the preflight (matched on T0's captured `claude plugin list` format); `claude` on PATH; note per-run cost (~$0.46, ~52s) and no CI gate. | infra-engineer | — |
| T4 | Write `provider.mjs` (Contract 2, native JS provider hook — class with `id()` + `async callApi`): copy `seedDir` to fresh temp dir + `git init`+commit via Node fs + `child_process` git (D5/S1); build PROVEN argv (no `--plugin-dir`, no `--permission-mode`); env allowlist; Node `spawn` timeout + SIGKILL, timeout CAUGHT and RETURNED as `{error:"TIMEOUT…"}` not thrown (D6); split-on-`\n` + `JSON.parse` → concatenated assistant transcript (D3); return `{output}`/`{error}` for timeout, missing binary (spawn ENOENT), missing key, no-output (D6/D7). | be-engineer | T0,T1 |
| T5 | Add a preflight enabled-plugin check before scoring, matching on T0's CAPTURED `claude plugin list` format (NOT a hardcoded grep — M-new-2); on failure hard-fail and PRINT the actual `claude plugin list` output in the diagnostic so format drift is debuggable (D9). Wire into provider startup or a config-time check. | be-engineer | T0,T4 |
| T6 | Author `promptfooconfig.yaml` (Contract 1): `file://provider.mjs` provider w/ config (claudeBin, timeoutSec=420), `defaultTest.options.provider`, env wiring. | be-engineer | T4 |
| T7 | Author ≤4 POSITIVE Hunt scenarios in `tests:` — each `vars.symptom` satisfies Contract 5 (symptom + repro + tried + suspected area + no-clarifying-questions directive); `vars.seedDir` points at a planted-bug seed. | be-engineer | T6 |
| T8 | Plant solvable bugs in the referenced seed skeleton(s) so positive scenarios reach CONFIRM+HANDOFF cleanly (no ABANDON flake); document each planted defect inline. | be-engineer | T7 |
| T9 | Author the NEGATIVE scenario (S4): `vars.symptom` states the bug CANNOT be reproduced and NO logs/evidence exist — proven F2 auto-ABANDON path (NOT "unresolvable-but-reproducible", which only stalls at a gate — S-new-1); override `assert` with `not-contains` on `**Root cause confirmed.**` and `> Root cause:` (Contract 3). | be-engineer | T0-neg,T7 |
| T10 | Add `defaultTest.assert` for positive scenarios: `contains` markers (`### Hunt board`, `Counters:`, BOLD `**Root cause confirmed.**`), triple regexes (Location/Mechanism/Trigger; Root cause/Fix approach/Verifying test) (Contract 3). | automation-engineer | T6 |
| T11 | Add the single `javascript` ordering assertion (`indexOf` strict-`<` chain, `-1` guard) — `### Hunt board` < `**Root cause confirmed.**` < `> Root cause:` (D4, US-2). | automation-engineer | T10 |
| T12 | Unit tests `provider.test.mjs` (node:test, `node --test`): stream-json parse, transcript concat, timeout→error mapping, missing-binary/key diagnostics, temp-repo git-init helper (mocks allowed, unit tier only; MUST NOT be in the live-API run — M3). | be-engineer | T2,T4 |
| T13 | Final full-suite verification: `npx promptfoo eval` against real `claude -p` + API; confirm exit 0 when positives+negative all pass; confirm non-zero exit when the deliberately-broken case (positive assertions run against a non-confirming transcript) FAILS because the confirm/handoff markers are absent — accurate regardless of whether that terminal is ABANDON or a stall, no ABANDON overclaim (US-1, US-6, S-new-1); confirm NO Python remains in the repo (no `evals/`, no `pyproject.toml`) — Node-only. | automation-engineer | T2,T3,T5,T8,T9,T11,T12 |

Parallelism: **T0 and T0-neg run first and gate the build** (T0 de-risks D2/D5/D9 + captures
plugin-list format; T0-neg de-risks the F2 negative terminal). T1 and T3 start immediately
alongside them. T4 (provider) is the critical path post-T0; T5/T6 follow it; assertions (T10/T11)
and unit tests (T12) fan out once config/provider shapes exist; scenarios (T7→T8/T9) run in
parallel with assertions. T13 (automation-engineer) depends on all builders and runs the real
suite + the non-zero-exit proof last.
