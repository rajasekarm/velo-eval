# Planted Bug — Off-by-one in pagination end index

## File
`paginator.py`, function `get_page`, line computing `end`.

## Defect
```python
end = start + size - 1   # BUG: drops the last item
```
Should be:
```python
end = start + size        # CORRECT: Python slice is exclusive at the right
```

## Effect
Every page is short by one item. For `size=10`, page 0 returns 9 items instead of 10.
The last item of each page is silently omitted.

## Symptom exposed by test
`test_first_page_returns_full_size` fails:
```
AssertionError: Expected 10 items, got 9: [1, 2, 3, 4, 5, 6, 7, 8, 9]
```
