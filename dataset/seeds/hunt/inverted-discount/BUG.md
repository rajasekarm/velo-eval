# Planted Bug — Wrong comparison operator in bulk discount check

## File
`pricing.py`, function `calculate_order_total`, the `if` condition.

## Defect
```python
if quantity > BULK_THRESHOLD:   # BUG: excludes the threshold boundary
```
Should be:
```python
if quantity >= BULK_THRESHOLD:  # CORRECT: threshold quantity qualifies for discount
```

## Effect
A customer ordering exactly `BULK_THRESHOLD` (10) units is charged the full unit
price ($50.00) instead of the discounted price ($40.00).  Orders of 11+ units
correctly receive the discount.  Orders of 9 and fewer correctly pay full price.

## Symptom exposed by test
`test_exactly_at_threshold_gets_discount` fails:
```
AssertionError: Expected $40.00 for qty=10 (bulk discount), got $50.00
(full price charged — boundary off by one operator)
```
