# velo-eval

Automated evaluation of the Velo Claude plugin. The current suite exercises the
`/velo:hunt` debug loop end-to-end against planted-bug fixture repos and asserts that
Hunt emits its structural phase markers in the correct order.

Engineering design: `.velo/tasks/promptfoo-hunt-evals/engineering-design-doc.md`

## Architecture

velo-eval is a [promptfoo](https://promptfoo.dev) suite driving the **real** Velo plugin
through `claude -p` (no mocks, real Anthropic API). It is fully Node — there is no Python
toolchain.

```mermaid
flowchart TB
    CFG[promptfooconfig.yaml<br/>scenarios + assertions]
    PROV[provider.mjs<br/>native JS provider hook]
    SEED["dataset/seeds/&lt;skel&gt;<br/>planted-bug fixtures"]
    CLI["claude -p --output-format stream-json<br/>(real Velo plugin via velo@local)"]

    CFG -->|each test: vars.symptom + seedDir| PROV
    SEED -->|copied into fresh temp repo<br/>git init + commit per run| PROV
    PROV -->|/velo:hunt &lt;symptom&gt;| CLI
    CLI -->|stream-json JSONL| PROV
    PROV -->|concatenated assistant transcript| CFG
    CFG -->|ordering + marker assertions| RESULT[pass / fail]
```

- `promptfooconfig.yaml` declares the scenarios and the assertions (marker presence + a
  single `javascript` ordering check).
- `provider.mjs` is a promptfoo native JS provider (loaded directly as `file://provider.mjs`,
  no build step). For each scenario it copies the seed fixture into a fresh temp dir, runs
  `git init` + a commit, then spawns `claude -p` there, parses the `stream-json` event stream,
  and returns the concatenated assistant-text transcript that the assertions run against.
- Fixtures live under `dataset/seeds/`. They are copied into temp repos per run, never linted
  or executed by any repo-level toolchain.

> `promptfooconfig.yaml` and `provider.mjs` are the suite entrypoints. They are added by a
> companion task in this migration; this README documents how the suite is set up and run.

## Prerequisites

- **Node >= 20.20 or >= 22.22** (recommended: 25, see `.nvmrc`) and **npm**. There is NO Python;
  nothing in this repo uses pip/pytest/ruff/mypy. (promptfoo requires `^20.20.0 || >=22.22.0`;
  Node 18–21 and 22.0–22.21 produce a broken install.)
- **`claude` on `PATH`** (the Claude Code CLI).
- **`ANTHROPIC_API_KEY` set** — the suite calls the real Anthropic API. There are no mocks.
- **Velo plugin enabled as `velo@local`** in the eval host's `~/.claude/settings.json`
  (`"velo@local": true`). The suite does NOT pass `--plugin-dir`; `/velo:hunt` resolves via the
  host's enabled marketplace. A preflight checks `claude plugin list` for `velo@local` and, on
  failure, prints the actual `claude plugin list` output so format drift is debuggable. (The exact
  match format is finalized by a companion task.)

## Install

```bash
npm install
```

This installs `promptfoo` locally (a devDependency) and generates `package-lock.json`.

## Run the eval

From the repo root:

```bash
export ANTHROPIC_API_KEY=sk-ant-...   # required, real API

npx promptfoo eval
# or
npm run eval
```

Each Hunt scenario is a real `claude -p` run: roughly **~$0.46 and ~52s per scenario**. The
suite is **informational** — it is NOT wired into a CI gate.

## Unit tests

The provider has zero-dependency unit tests using the built-in Node test runner
(`node:test`). These are the only place mocks are allowed; they MUST NOT trigger a live
`claude -p` / API call.

```bash
npm test
# (runs: node --test)
```

## Type-checking

`provider.mjs` is plain ESM typed via JSDoc; `tsconfig.json` (`checkJs: true`, `noEmit: true`)
type-checks it with no build step (promptfoo loads the `.mjs` directly).

```bash
npx tsc --noEmit
```
