"""Failing test that surfaces the wrong comparison operator in pricing.calculate_order_total."""
from pricing import calculate_order_total, BULK_THRESHOLD, UNIT_PRICE, DISCOUNT_PRICE


def test_exactly_at_threshold_gets_discount():
    """A quantity of exactly BULK_THRESHOLD should receive the discounted price."""
    qty = BULK_THRESHOLD  # 10
    expected = qty * DISCOUNT_PRICE  # 40.00
    result = calculate_order_total(qty)
    # BUG: actual returns 50.00 (full price) because `>` excludes the threshold
    assert result == expected, (
        f"Expected ${expected:.2f} for qty={qty} (bulk discount), "
        f"got ${result:.2f} (full price charged — boundary off by one operator)"
    )


def test_above_threshold_gets_discount():
    """A quantity above BULK_THRESHOLD should receive the discounted price."""
    qty = BULK_THRESHOLD + 1  # 11
    expected = qty * DISCOUNT_PRICE
    result = calculate_order_total(qty)
    assert result == expected, f"Expected ${expected:.2f}, got ${result:.2f}"


def test_below_threshold_pays_full_price():
    """A quantity below BULK_THRESHOLD should pay full price."""
    qty = BULK_THRESHOLD - 1  # 9
    expected = qty * UNIT_PRICE
    result = calculate_order_total(qty)
    assert result == expected, f"Expected ${expected:.2f}, got ${result:.2f}"
