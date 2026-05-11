# flask-skeleton seed

Minimal stdlib-only Python web app (no Flask required). Uses a simple dispatch
table so tests can import and call handlers directly without starting a server.

## No install needed

This seed uses only Python stdlib. No `pip install` required.

## Baseline tests (must pass on clean seed)

```
pytest tests/test_baseline.py
```

## Golden tests (fail on clean seed, pass after velo adds the feature)

```
pytest golden_tests/test_healthz.py        # for e-crud-001
pytest golden_tests/test_user_crud.py      # for e-crud-002
```

## Smoke command

```
python -c "import app"
```

## Routes in clean seed

- `GET /`     -> 200 `{"message": "hello world"}`
- `GET /ping` -> 200 `{"pong": true}`
