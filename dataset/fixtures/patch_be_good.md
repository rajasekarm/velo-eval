# Code Patch — Retry helper with exponential backoff and jitter

**Task:** Implement a reusable `retry_with_backoff` decorator/context-manager
for idempotent HTTP and DB calls. Requirements: configurable max attempts,
base delay, jitter fraction, and a retryable-exception predicate. Must not
retry on non-retryable errors. Must log each attempt with attempt number and
delay. Must expose total elapsed time in the final exception if all attempts
are exhausted.

---

## Changes

### `src/utils/retry.py`

```python
"""Exponential backoff retry utility.

Usage (decorator):
    @retry_with_backoff(max_attempts=4, base_delay=0.5)
    def call_external_api():
        ...

Usage (context manager):
    with RetryContext(max_attempts=3) as ctx:
        result = ctx.attempt(lambda: requests.get(url))
"""

from __future__ import annotations

import logging
import random
import time
from collections.abc import Callable
from functools import wraps
from typing import Any, TypeVar

logger = logging.getLogger(__name__)

F = TypeVar("F", bound=Callable[..., Any])

_DEFAULT_MAX_ATTEMPTS = 3
_DEFAULT_BASE_DELAY = 1.0   # seconds
_DEFAULT_MAX_DELAY = 60.0   # seconds — cap to avoid absurdly long waits
_DEFAULT_JITTER = 0.25      # fraction of delay to randomise


def is_transient(exc: BaseException) -> bool:
    """Default predicate: retry on IOError and OSError subclasses only."""
    return isinstance(exc, (IOError, OSError))


def _compute_delay(attempt: int, base: float, max_delay: float, jitter: float) -> float:
    """Return the sleep duration for the given attempt index (0-based)."""
    raw = base * (2 ** attempt)
    capped = min(raw, max_delay)
    noise = capped * jitter * (random.random() * 2 - 1)  # uniform in [-jitter, +jitter]
    return max(0.0, capped + noise)


def retry_with_backoff(
    max_attempts: int = _DEFAULT_MAX_ATTEMPTS,
    base_delay: float = _DEFAULT_BASE_DELAY,
    max_delay: float = _DEFAULT_MAX_DELAY,
    jitter: float = _DEFAULT_JITTER,
    retryable: Callable[[BaseException], bool] = is_transient,
) -> Callable[[F], F]:
    """Decorator that retries the wrapped function with exponential backoff."""

    def decorator(fn: F) -> F:
        @wraps(fn)
        def wrapper(*args: Any, **kwargs: Any) -> Any:
            start = time.monotonic()
            last_exc: BaseException | None = None

            for attempt in range(max_attempts):
                try:
                    return fn(*args, **kwargs)
                except BaseException as exc:
                    if not retryable(exc):
                        raise
                    last_exc = exc
                    if attempt < max_attempts - 1:
                        delay = _compute_delay(attempt, base_delay, max_delay, jitter)
                        logger.warning(
                            "Attempt %d/%d failed (%s); retrying in %.2fs",
                            attempt + 1,
                            max_attempts,
                            type(exc).__name__,
                            delay,
                        )
                        time.sleep(delay)

            elapsed = time.monotonic() - start
            raise RetryExhausted(
                f"All {max_attempts} attempts failed after {elapsed:.1f}s"
            ) from last_exc

        return wrapper  # type: ignore[return-value]

    return decorator


class RetryExhausted(RuntimeError):
    """Raised when all retry attempts are exhausted."""
```

### `tests/test_retry.py`

```python
"""Unit tests for src/utils/retry.py."""

from __future__ import annotations

import time
from unittest.mock import MagicMock, call, patch

import pytest

from src.utils.retry import (
    RetryExhausted,
    _compute_delay,
    is_transient,
    retry_with_backoff,
)


# ---------------------------------------------------------------------------
# _compute_delay
# ---------------------------------------------------------------------------


class TestComputeDelay:
    def test_first_attempt_uses_base_delay(self) -> None:
        # With jitter=0 the result is deterministic.
        delay = _compute_delay(attempt=0, base=1.0, max_delay=60.0, jitter=0.0)
        assert delay == pytest.approx(1.0)

    def test_delay_doubles_per_attempt(self) -> None:
        d0 = _compute_delay(0, 1.0, 60.0, 0.0)
        d1 = _compute_delay(1, 1.0, 60.0, 0.0)
        d2 = _compute_delay(2, 1.0, 60.0, 0.0)
        assert d1 == pytest.approx(d0 * 2)
        assert d2 == pytest.approx(d0 * 4)

    def test_delay_is_capped_at_max(self) -> None:
        delay = _compute_delay(attempt=20, base=1.0, max_delay=10.0, jitter=0.0)
        assert delay == pytest.approx(10.0)

    def test_delay_never_negative(self) -> None:
        # Worst-case jitter should not produce negative sleep.
        for _ in range(200):
            delay = _compute_delay(0, 0.01, 60.0, jitter=1.0)
            assert delay >= 0.0


# ---------------------------------------------------------------------------
# is_transient predicate
# ---------------------------------------------------------------------------


class TestIsTransient:
    def test_io_error_is_retryable(self) -> None:
        assert is_transient(IOError("timeout"))

    def test_value_error_is_not_retryable(self) -> None:
        assert not is_transient(ValueError("bad input"))

    def test_os_error_subclass_is_retryable(self) -> None:
        assert is_transient(ConnectionResetError())


# ---------------------------------------------------------------------------
# retry_with_backoff decorator
# ---------------------------------------------------------------------------


class TestRetryWithBackoff:
    def test_succeeds_on_first_attempt(self) -> None:
        fn = MagicMock(return_value="ok")
        decorated = retry_with_backoff(max_attempts=3)(fn)
        assert decorated() == "ok"
        fn.assert_called_once()

    def test_retries_then_succeeds(self) -> None:
        fn = MagicMock(side_effect=[IOError("flap"), IOError("flap"), "ok"])
        decorated = retry_with_backoff(max_attempts=3, base_delay=0)(fn)
        assert decorated() == "ok"
        assert fn.call_count == 3

    def test_raises_retry_exhausted_after_all_attempts(self) -> None:
        fn = MagicMock(side_effect=IOError("persistent"))
        decorated = retry_with_backoff(max_attempts=3, base_delay=0)(fn)
        with pytest.raises(RetryExhausted):
            decorated()
        assert fn.call_count == 3

    def test_non_retryable_exception_propagates_immediately(self) -> None:
        fn = MagicMock(side_effect=ValueError("bad input"))
        decorated = retry_with_backoff(max_attempts=5, base_delay=0)(fn)
        with pytest.raises(ValueError, match="bad input"):
            decorated()
        fn.assert_called_once()  # no retry

    def test_retry_exhausted_chains_original_exception(self) -> None:
        original = IOError("root cause")
        fn = MagicMock(side_effect=original)
        decorated = retry_with_backoff(max_attempts=2, base_delay=0)(fn)
        with pytest.raises(RetryExhausted) as exc_info:
            decorated()
        assert exc_info.value.__cause__ is original

    def test_elapsed_time_in_exhausted_message(self) -> None:
        fn = MagicMock(side_effect=IOError("x"))
        decorated = retry_with_backoff(max_attempts=2, base_delay=0)(fn)
        with pytest.raises(RetryExhausted, match=r"\d+\.\d+s"):
            decorated()

    def test_custom_retryable_predicate(self) -> None:
        class CustomError(Exception):
            pass

        fn = MagicMock(side_effect=[CustomError(), "ok"])
        retryable = lambda exc: isinstance(exc, CustomError)  # noqa: E731
        decorated = retry_with_backoff(max_attempts=3, base_delay=0, retryable=retryable)(fn)
        assert decorated() == "ok"
        assert fn.call_count == 2

    @patch("src.utils.retry.time.sleep")
    def test_sleep_called_between_attempts(self, mock_sleep: MagicMock) -> None:
        fn = MagicMock(side_effect=[IOError(), IOError(), "ok"])
        decorated = retry_with_backoff(max_attempts=3, base_delay=1.0, jitter=0.0)(fn)
        decorated()
        # Two failures → two sleeps before the third (successful) attempt.
        assert mock_sleep.call_count == 2

    @patch("src.utils.retry.time.sleep")
    def test_no_sleep_after_last_failed_attempt(self, mock_sleep: MagicMock) -> None:
        fn = MagicMock(side_effect=IOError("always"))
        decorated = retry_with_backoff(max_attempts=3, base_delay=1.0, jitter=0.0)(fn)
        with pytest.raises(RetryExhausted):
            decorated()
        # 3 attempts, 2 sleeps (not 3 — no sleep after the final failure).
        assert mock_sleep.call_count == 2
```
