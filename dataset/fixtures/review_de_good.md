# Code Review — PR #2214: Add graceful shutdown handler for HTTP server

**Reviewer:** Distinguished Engineer
**PR scope:** Adds SIGTERM/SIGINT handling to the Flask dev and Gunicorn
production server so in-flight requests complete before the process exits.

---

## Summary

The implementation gets the core shutdown sequence right and the approach is
idiomatic for this stack. Three findings below: one blocking correctness issue
that will cause data loss under real-world load, one medium-risk edge case in
the timeout path, and one non-blocking improvement to observability. No scope
creep — staying within the PR boundary.

---

## Findings

### [BLOCKING] Shutdown flag is set before drain completes (src/server/lifecycle.py:L61–L74)

**Severity:** High — in-flight requests will be dropped under concurrent load.

The current sequence sets `_shutdown_requested = True` and then immediately
calls `server.stop(grace=GRACE_PERIOD_SECONDS)`:

```python
def _handle_signal(signum, frame):
    logger.info("Signal %s received; shutting down", signum)
    _shutdown_requested = True          # L61
    server.stop(grace=GRACE_PERIOD_SECONDS)   # L62
```

The problem is that `_shutdown_requested` is read by the request dispatcher in
`src/server/dispatch.py:L22` to reject incoming requests with 503. Setting it
before `server.stop()` means requests already accepted into the queue (but not
yet dispatched to a worker) will be rejected mid-flight. Under a traffic spike
at shutdown time (e.g., during a rolling deploy), this silently drops requests
that were already acknowledged at the TCP level.

**Recommended fix:** Reverse the order — let `server.stop(grace=...)` drain the
accept queue first, then set the flag, or use the `on_starting`/`worker_exit`
Gunicorn hooks which fire in the correct sequence. The `GracefulShutdownMixin`
in `src/utils/server_hooks.py` (added in PR #2189) already implements this
correctly and is available to reuse:

```python
def _handle_signal(signum, frame):
    logger.info("Signal %s received; initiating drain", signum)
    server.stop(grace=GRACE_PERIOD_SECONDS)   # drain first
    _shutdown_requested = True                 # reject new after drain
```

This is a one-line reorder — no new logic needed.

---

### [MEDIUM] Grace period expiry silently kills workers without logging
(src/server/lifecycle.py:L89)

**Severity:** Medium — operator has no signal that requests were forcibly
terminated rather than completed cleanly.

When `server.stop(grace=GRACE_PERIOD_SECONDS)` times out, Gunicorn sends
SIGKILL to remaining workers. Nothing in this PR logs or metrics-increments
on that path. In practice, a 30-second grace period is enough most of the time,
but during a DB slowdown (the most common cause of prolonged in-flight
requests), operators have no way to distinguish "clean shutdown" from
"requests killed mid-flight."

Consider hooking into the Gunicorn `worker_exit` callback to log and increment
a counter when a worker is exited forcibly (exit code != 0):

```python
def worker_exit(server, worker):
    if worker.exitcode != 0:
        logger.error(
            "Worker %s exited with code %s during shutdown — "
            "in-flight requests may have been dropped",
            worker.pid, worker.exitcode,
        )
        metrics.increment("server.shutdown.forced_worker_kill")
```

Whether to block the merge on this is a judgement call; at minimum a follow-on
ticket should be created before this ships to production.

---

### [NON-BLOCKING] `GRACE_PERIOD_SECONDS` is hardcoded, not read from config
(src/server/lifecycle.py:L14)

**Severity:** Low — no correctness impact, but makes it harder to tune per
environment without a code change.

The constant is set to `30` at module level. Other timeout values in this
codebase (e.g., `DB_CONNECT_TIMEOUT_S`, `REDIS_SOCKET_TIMEOUT_S`) are read
from `settings.py` which in turn reads from environment variables. Aligning
to the same pattern lets platform operators tune the grace period in staging
without a deploy:

```python
# settings.py
SHUTDOWN_GRACE_PERIOD_S: int = int(os.getenv("SHUTDOWN_GRACE_PERIOD_S", "30"))
```

One-line change; worth doing before merge to avoid a follow-on ticket.

---

## What's done well

- The double-signal fast-exit (second SIGTERM within the grace window triggers
  immediate `sys.exit`) is exactly right for container environments and is
  well-tested (test_lifecycle.py:L88–L102).
- The `_shutdown_requested` flag is read atomically via a threading `Event`,
  not a plain boolean — correct for multi-threaded Gunicorn workers.
- Health check endpoint (`/readyz`) correctly returns 503 once shutdown is
  initiated, which integrates cleanly with Kubernetes readiness probe behaviour.
