# express-skeleton seed

Minimal Node.js app using stdlib `node:test` runner and no npm dependencies.
Requires Node 18+ (built-in test runner).

## No npm install needed

No `node_modules`. Tests use `node:test` and `node:assert` (stdlib).
The app module uses no npm packages.

## Baseline tests (pass on clean seed)

```
node --test tests/baseline.test.js
```

Or via npm:

```
npm test
```

## Golden tests (fail on clean seed, pass after velo adds feature)

```
node --test golden_tests/todos.test.js           # for e-crud-004
node --test golden_tests/middleware_logging.test.js  # for e-feature-003 / e-multifile-001
```

## Smoke command

```
node -e "require('./src/index')"
```

## Routes in clean seed

- `GET /`       -> 200 `{"message": "hello from express-skeleton"}`
- `GET /health` -> 200 `{"alive": true}`
- `GET /version`-> 200 `{"version": "1.0.0"}`
