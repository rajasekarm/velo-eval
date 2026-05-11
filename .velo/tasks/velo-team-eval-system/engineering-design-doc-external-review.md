## External Review

### Critical (must fix before build)

- [US-6/E2E correctness]: EDD says `/velo:new` “captures generated code, applies it to seed repo,” but the design never defines a patch contract. `invoke_velo()` runs Claude in `acceptEdits` mode inside the temp repo and then immediately runs tests, so “apply generated patches” is implicit side effect, not a validated step. This makes failures ambiguous: no patch produced, patch malformed, Claude edited wrong files, tests failed, or permissions blocked. Suggested fix: define an explicit E2E artifact contract: after invocation, capture git diff, require non-empty diff unless the case expects clarification/no-op, store diff path, and classify “no diff” separately from test failure.

- [Security/subprocess execution]: The harness runs Claude with edit permissions and runs `golden_test_cmd` using `shell=True` against corpus repos. This is a command-injection and local-machine mutation risk, especially if corpus entries can include arbitrary shell. Suggested fix: require golden commands as argv arrays, validate commands against an allowlist such as `pytest`/`npm test`/`npx jest`, run in a temp directory with constrained env, and document that only trusted local corpus repos are supported in v1.

- [Persona resolution correctness]: `PERSONA_MAP` is knowingly approximate and maps `de` and `reviewer` to the same file, while `tl` maps to `skills/spec-writing.md`. That undermines US-3/US-4 because scoring “against persona” may be scoring against the wrong persona. Suggested fix: make persona files part of corpus validation and fail build approval until the actual Velo plugin persona inventory is reconciled. Do not start implementation with a placeholder map.

- [Cost attribution feasibility]: D8 assumes Claude JSON stream events can partition usage and cost by agent via Task boundaries. That is the core of US-8, but the design does not prove the event stream actually contains per-agent usage/cost. If the CLI only emits aggregate usage, per-agent cost breakdown is impossible as designed. Suggested fix: add a spike task before T9/T10 to capture real Claude CLI JSON for `/velo:yo`, `/velo:new`, `/velo:task`, then freeze a documented event schema fixture.

- [Inspect integration ambiguity]: The EDD claims each suite is an Inspect `Task`, but the post-processing model writes SQLite rows after `inspect_eval()`. It is unclear how solver/scorer outputs, retries, verdicts, metrics, and partial interrupted results flow from Inspect logs into SQLite. This threatens US-1 through US-8. Suggested fix: define the exact data boundary: either use Inspect primarily as the runner and implement custom scorers that emit structured metadata, or drop Inspect for v1 and use a simpler deterministic Python harness.

### Significant (should fix)

- [US mapping gaps]: US-1 maps to routing solver/scorer, US-2 to summary printer, US-3/US-4 to judge/persona/rubric, US-5 to persona drift, US-6/US-7 to e2e runner, and US-8 to SQLite/metrics. However, `expected_gates` is loaded but never scored or reported, despite being part of US-1 acceptance criteria. Suggested fix: define gate extraction and scoring explicitly, even if v1 only reports expected subset presence.

- [Error taxonomy inconsistency]: The PRD says persona file missing should abort with clear error, but EDD classifies persona missing as `CORPUS_ERROR`. The PRD says missing fixture should not be opaque, but EDD lists missing fixture as `SKIP` without explaining aggregate behavior. Suggested fix: create a verdict matrix per suite with “counts in denominator?” and “exit code?” columns.

- [Corpus validation vs runtime skip conflict]: Missing required e2e fields are supposed to emit `SKIP`, but Pydantic validation says missing required fields fail before any subprocess fires. Those are different behaviors. Suggested fix: make `seed_repo` and `golden_test_cmd` optional in schema if SKIP is desired, or keep them required and remove the SKIP acceptance path for missing fields.

- [Clean-seed test logic is backwards for some golden tests]: Running golden tests before applying changes will fail for many valid tasks because the requested feature is absent. The PRD’s “golden test command exits non-zero on a clean seed” means broken corpus only if the clean-seed baseline is expected to pass. For feature tests, failing before implementation is normal. Suggested fix: add `baseline_test_cmd` separately, or remove clean-seed golden execution.

- [Artifact corpus practicality]: The artifact suite mixes fixture-based anchors and live-generated artifacts, but the scoring expectations are anchor-based. If fixtures are used, the Velo system is not being evaluated for artifact generation. If live generation is used, “known-good/known-bad” anchors are not stable. Suggested fix: separate `artifact_judge_calibration` fixtures from `artifact_generation_eval` prompts.

- [CLI ergonomics]: The PRD says one command per suite, but the shared CLI defines `--filter`, `--run-id`, `--no-db`, etc. without documenting whether filters match prompt IDs, brief IDs, artifact IDs, or comma-separated globs. Suggested fix: document accepted filter syntax and print selected case count before execution.

- [DB primary key risk]: `PRIMARY KEY (run_id, suite, prompt_id, agent_name)` with `agent_name=''` for routing is workable, but multiple rows for the same agent in one prompt are impossible. E2E may invoke the same agent multiple times. Suggested fix: add `row_id` or `sequence_no`, and keep `(run_id, suite, prompt_id)` as a query index.

- [Task breakdown missing spikes]: There is no task to verify Claude CLI auth, plugin availability, JSON event shape, `--plugin velo` support, or headless permission behavior. These are existential assumptions. Suggested fix: add T0 “integration spike” before T1/T9.

- [Test plan incomplete for verdicts]: The test matrix does not explicitly cover every verdict and PRD edge case: TIMEOUT from plugin, TIMEOUT from golden command, SKIP missing seed, SKIP missing command, CORPUS_ERROR clean-seed issue, JUDGE_ERROR retry exhaustion, interrupted run partial commit, concurrent WAL writes, NULL cost aggregation. Suggested fix: add explicit tests for each.

### Minor (worth noting)

- [Model name]: `claude-opus-4-7` may be a placeholder; pinning an invalid or unavailable model will break first run. Make judge model configurable.

- [Git URLs]: PRD allows seed repo path or git URL; EDD narrows v1 to local seeds. That is fine, but the PRD should be updated or the EDD should mark git URL support as deferred.

- [Aggregation wording]: `avg_latency=4.2s` vs `wall_time_ms` and `avg_wall=142s` should use one naming convention.

- [Output tail]: E2E captures only `stdout`; many test failures print to `stderr`. Tail combined stdout+stderr.

- [Secrets]: The doc should say which env vars are required for Anthropic/Claude auth and confirm they are never written to SQLite or logs.

- [runs/logs]: Task breakdown mentions `.gitignore`, but the design should explicitly require `runs/`, temp diffs, and logs to be ignored.

### Verdict

REVISE
