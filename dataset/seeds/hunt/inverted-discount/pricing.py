"""
Order pricing module.

A customer qualifies for the bulk discount when their order quantity is
AT LEAST the BULK_THRESHOLD.  The discounted unit price is DISCOUNT_PRICE.
"""

BULK_THRESHOLD = 10   # minimum units for bulk discount
UNIT_PRICE = 5.00
DISCOUNT_PRICE = 4.00  # price per unit when bulk discount applies


def calculate_order_total(quantity: int) -> float:
    """Return the total price for `quantity` units, applying bulk discount if eligible.

    Bulk discount applies when quantity >= BULK_THRESHOLD.

    BUG (inverted/wrong comparison operator): uses `>` instead of `>=`, so an
    order of exactly BULK_THRESHOLD units is charged at the full unit price
    rather than the discounted price.  A customer ordering exactly 10 units
    pays $50.00 instead of $40.00.
    """
    # BUG: should be `quantity >= BULK_THRESHOLD`, not `quantity > BULK_THRESHOLD`
    if quantity > BULK_THRESHOLD:
        return quantity * DISCOUNT_PRICE
    return quantity * UNIT_PRICE
