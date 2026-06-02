"""Failing test that surfaces the off-by-one bug in paginator.get_page."""
from paginator import get_page


def test_first_page_returns_full_size():
    items = list(range(1, 101))  # 100 items: 1..100
    result = get_page(items, page=0, size=10)
    # Expects 10 items: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
    # BUG: actual returns 9 items — [1, 2, 3, 4, 5, 6, 7, 8, 9] (last item dropped)
    assert len(result) == 10, f"Expected 10 items, got {len(result)}: {result}"
    assert result[-1] == 10, f"Expected last item to be 10, got {result[-1]}"


def test_last_page_is_correct():
    items = list(range(1, 11))  # 10 items exactly: 1..10
    result = get_page(items, page=0, size=10)
    assert result == list(range(1, 11)), f"Expected all 10 items, got: {result}"
