# Seed Repos for velo-eval E2E Suite

Each subdirectory is a self-contained seed repo that the e2e harness copies into
a tempdir before invoking velo. Velo edits land in-place; `git diff` is captured
as the artifact; then the `golden_test_cmd` is run to determine PASS/FAIL.

## Dependency policy

All four seeds use **stdlib only** — no npm install or pip install is required
in the tempdir. This means the harness can run offline after the repo is checked out.

- `flask-skeleton/`  — Python stdlib dispatch table, pytest (must be on PATH)
- `fastapi-skeleton/` — Python stdlib dispatch table, pytest (must be on PATH)
- `express-skeleton/` — Node.js 18+ stdlib `node:test` runner, no npm deps
- `cli-skeleton/`    — Python stdlib argparse, pytest (must be on PATH)

## Operator pre-requisites

The eval operator's machine must have:
- Python 3.11+ with `pytest` available (`pip install pytest` once globally)
- Node.js 18+ for the express-skeleton tests

No network access is needed during an eval run.

## Seed structure

Each seed contains:

```
<seed>/
  README.md               -- description + run commands
  <main module(s)>        -- the app/library under test
  tests/
    test_baseline.py      -- passes on clean seed (or baseline.test.js)
  golden_tests/
    test_<feature>.py     -- fails on clean seed; expected to pass after velo
```

## Verifying a seed locally

```bash
cd dataset/seeds/flask-skeleton
python -c "import app"                       # smoke check
pytest tests/test_baseline.py -q            # must pass
pytest golden_tests/test_healthz.py -q      # must fail (clean seed)

cd ../express-skeleton
node -e "require('./src/index')"             # smoke check
node --test tests/baseline.test.js          # must pass
node --test golden_tests/todos.test.js      # must fail (clean seed)
```
