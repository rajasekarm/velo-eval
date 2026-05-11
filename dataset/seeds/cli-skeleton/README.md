# cli-skeleton seed

Minimal Python CLI using argparse (stdlib only). No pip install required.

## No install needed

Python stdlib only. No `pip install`.

## Baseline tests (pass on clean seed)

```
pytest tests/test_baseline.py
```

## Golden tests (fail on clean seed, pass after velo adds feature)

```
pytest golden_tests/test_count_command.py   # for e-feature-002
pytest golden_tests/test_config_file.py     # for e-multifile-002
```

## Smoke command

```
python -c "import cli"
```

## Commands in clean seed

- `cli.py greet <name>` -- prints `Hello, <name>!`
- `cli.py shout <text>` -- prints text uppercased
