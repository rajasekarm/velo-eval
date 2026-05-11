# fastapi-skeleton seed

Minimal stdlib-only Python app mimicking FastAPI semantics (dispatch table,
no actual FastAPI or uvicorn required).

## No install needed

Python stdlib only. No `pip install`.

## Baseline tests (pass on clean seed)

```
pytest tests/test_baseline.py
```

## Golden tests (fail on clean seed, pass after velo adds feature)

```
pytest golden_tests/test_item_crud.py       # for e-crud-003
pytest golden_tests/test_metrics_endpoint.py  # for e-feature-001
```

## Smoke command

```
python -c "import app"
```

## Routes in clean seed

- `GET /`       -> 200 `{"message": "FastAPI skeleton"}`
- `GET /items`  -> 200 `[]`
- `GET /status` -> 200 `{"status": "running", "item_count": 0}`
