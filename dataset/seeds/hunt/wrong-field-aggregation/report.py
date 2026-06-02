"""
Sales report aggregator.

Each sale record is a dict with keys:
    id       (str)   — unique sale identifier
    revenue  (float) — amount received from the customer
    cost     (float) — cost of goods sold

The summary report should total `revenue` across all sales, not `cost`.
"""

from typing import List, Dict, Any


def total_revenue(sales: List[Dict[str, Any]]) -> float:
    """Return the sum of `revenue` across all sale records.

    BUG (wrong variable / wrong key): the function accumulates `sale["cost"]`
    instead of `sale["revenue"]`, so the returned total is the total cost of
    goods sold, not total revenue.  When cost != revenue the result is wrong.
    """
    total = 0.0
    for sale in sales:
        # BUG: should be `sale["revenue"]`, not `sale["cost"]`
        total += sale["cost"]
    return total
