"""
Pagination helper for slicing ordered item lists.

Usage:
    items = list(range(1, 101))   # 100 items, ids 1..100
    page  = get_page(items, page=3, size=10)
    # expected: [21, 22, 23, 24, 25, 26, 27, 28, 29, 30]
"""


def get_page(items, page: int, size: int) -> list:
    """Return a slice of `items` for the given 0-indexed page number and page size.

    Args:
        items: Ordered sequence of items.
        page:  0-based page index.
        size:  Maximum number of items per page.

    Returns:
        The items for that page.

    BUG (off-by-one): `end` is calculated as `start + size - 1` instead of
    `start + size`, so the last item on every page is silently dropped.
    For size=10, page=0 this returns items[0:9] (9 items) instead of items[0:10].
    """
    start = page * size
    # BUG: should be `start + size`, not `start + size - 1`
    end = start + size - 1
    return list(items[start:end])
