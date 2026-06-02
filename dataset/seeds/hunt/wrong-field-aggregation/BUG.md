# Planted Bug — Wrong dictionary key in revenue aggregation

## File
`report.py`, function `total_revenue`, the accumulation line inside the loop.

## Defect
```python
total += sale["cost"]    # BUG: reads the wrong field
```
Should be:
```python
total += sale["revenue"] # CORRECT: sums the revenue field
```

## Effect
`total_revenue()` returns the sum of `cost` values (410.00) instead of the
sum of `revenue` values (700.00) for the sample dataset.  The dashboard shows
the wrong figure — total cost of goods sold instead of total revenue — causing
a silent, incorrect business report.

## Symptom exposed by test
`test_total_revenue_sums_revenue_not_cost` fails:
```
AssertionError: Expected total revenue 700.0, got 410.0.
Hint: the function may be summing 'cost' (410.0) instead of 'revenue'.
```
