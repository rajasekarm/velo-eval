---
slug: velo-eval-system
aliases: [velo-eval, eval-system, velo-team-eval]
---

# Velo Eval System — Context

2026-05-10: Established four eval axes — routing correctness, artifact quality (LLM-judge), e2e task success, cost/latency instrumentation.
2026-05-10: Stack locked: Inspect harness, SQLite storage, three task suites (routing.py, artifacts.py, e2e.py), 30-prompt synthetic corpus.
2026-05-10: No UI dashboard, no SaaS platforms, no historical log mining — all explicitly out of scope.
2026-05-10: Routing scoring: exact-match on skill, lenient (expected is subset of actual) on agents, corpus entries must carry expected_skill + expected_agents annotations.
2026-05-10: Artifact scoring: LLM judge at temperature=0, 1–5 rubric, pass threshold = mean >= 3.5; persona file SHA stored per run to detect rubric drift.
2026-05-10: E2E corpus contract: seed_repo + golden_test_cmd per brief; missing either emits SKIP not error; 5-minute timeout per case.
2026-05-10: Per-agent cost/latency written to SQLite (WAL mode) keyed by agent_name + run_id; each agent must emit structured record at execution end.
2026-05-10: Corpus: 10 routing prompts (5 categories), 10 artifact prompts (2 per agent, one known-good anchor + one known-bad anchor), 10 e2e briefs (4 categories).
2026-05-10: CI gate deferred — eval is informational v1, not a merge blocker.
2026-06-02: Stack pivot — retiring custom inspect-ai harness (~1,750 LOC) in favour of promptfoo (Node/npm) as the runner + assertion layer; inspect-ai dependency dropped.
2026-06-02: This pass covers Hunt mode only; routing/artifacts/e2e/PM coverage not ported — accepted deliberate gap, existing dataset/ YAMLs retained on disk for a future pass.
