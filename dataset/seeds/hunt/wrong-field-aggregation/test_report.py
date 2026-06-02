"""Failing test that surfaces the wrong-key bug in report.total_revenue."""
from report import total_revenue


SALES = [
    {"id": "S001", "revenue": 200.00, "cost": 120.00},
    {"id": "S002", "revenue": 350.00, "cost": 200.00},
    {"id": "S003", "revenue": 150.00, "cost":  90.00},
]

EXPECTED_REVENUE = 700.00  # 200 + 350 + 150
EXPECTED_COST    = 410.00  # 120 + 200 +  90  (what the buggy code returns)


def test_total_revenue_sums_revenue_not_cost():
    """total_revenue should sum the `revenue` field, not `cost`."""
    result = total_revenue(SALES)
    # BUG: actual returns 410.00 (sum of costs) instead of 700.00 (sum of revenues)
    assert result == EXPECTED_REVENUE, (
        f"Expected total revenue {EXPECTED_REVENUE}, got {result}. "
        f"Hint: the function may be summing 'cost' ({EXPECTED_COST}) instead of 'revenue'."
    )


def test_total_revenue_with_zero_cost():
    """Revenue should be summed correctly even when cost is 0."""
    sales = [{"id": "X1", "revenue": 500.00, "cost": 0.00}]
    assert total_revenue(sales) == 500.00
