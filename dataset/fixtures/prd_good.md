# PRD — Request ID Middleware for Cross-Service Correlation

## Problem Statement

On-call engineers at internal platform teams spend 30–60 minutes per incident
tracing a single user-facing error across 4–6 microservices. Each service logs
independently, uses its own request identifier format (or none at all), and
there is no shared field to correlate a frontend error, an API gateway log, and
a downstream worker failure to the same originating request. As a result,
debugging production issues requires manually stitching together timestamps and
IP addresses — a slow, error-prone process that extends mean-time-to-resolution
(MTTR) and increases on-call fatigue.

This PRD describes a request-ID middleware layer that propagates a canonical
`X-Request-ID` header across all HTTP hops within the service mesh, injects the
ID into every structured log line for the duration of the request, and surfaces
it in error responses so that users can include it when filing support tickets.

The middleware is a shared library consumed by each service; it requires no
changes to inter-service business logic.

## User Stories

### US-1 — Trace a request end-to-end from a single log query

**As an** on-call engineer,
**I want to** search logs by a single `request_id` field and see every log line
from every service that handled that request,
**so that** I can reconstruct the full execution path without manually joining
on timestamps.

**Acceptance Criteria:**
- Every inbound HTTP request receives a `request_id` (UUID v4) either forwarded
  from the incoming `X-Request-ID` header or generated fresh if the header is
  absent.
- The `request_id` is injected into the Python logging context (via
  `structlog.contextvars` or equivalent) before any application handler runs,
  so every log statement within that request's thread/task automatically includes
  it.
- When a service makes an outbound HTTP call, the middleware attaches
  `X-Request-ID: <current_id>` to the outgoing request automatically.
- A log search for `request_id = "<uuid>"` in any observability system returns
  all correlated lines across services within 30 seconds of the request
  completing.

### US-2 — Include the request ID in error responses for user-facing support

**As a** support engineer,
**I want to** ask a user for the `request_id` from their error message and look
it up directly in logs,
**so that** I can resolve their issue without needing a screen recording or
timestamp approximation.

**Acceptance Criteria:**
- All 4xx and 5xx JSON responses include a top-level `"request_id"` field with
  the same UUID used throughout the request lifecycle.
- The `X-Request-ID` response header is set on every response (including 2xx),
  so browser developer tools can expose it.
- The `request_id` in the response body must match the value in the outbound
  `X-Request-ID` response header exactly.

### US-3 — Enforce a safe upper bound on externally supplied IDs

**As a** security engineer,
**I want to** ensure that client-supplied `X-Request-ID` values are sanitised
before being propagated or logged,
**so that** a malicious caller cannot inject log-injection payloads or
excessively long strings into our log pipeline.

**Acceptance Criteria:**
- If the incoming `X-Request-ID` header value is longer than 128 characters,
  the middleware discards it and generates a fresh UUID; a `WARN` log line notes
  the rejection.
- If the header value contains characters outside `[A-Za-z0-9\-_]`, it is
  discarded and replaced in the same way.
- The sanitisation rules are configurable via an environment variable
  (`REQUEST_ID_MAX_LEN`, `REQUEST_ID_ALLOWED_CHARS`) so individual services can
  tighten but not loosen the defaults.
- A unit test suite ships with the middleware covering: valid passthrough, too
  long, invalid characters, and absent header.

## Out of Scope

- Distributed tracing spans (OpenTelemetry / Jaeger) — the request ID is a
  simpler correlation primitive, not a replacement for tracing.
- Sampling or rate-limiting of log output — handled by the logging layer.
- Persistent storage of request IDs or audit log correlation — follow-on work.
- Metrics on request ID collision rate — not expected with UUID v4 but can be
  added post-launch.
- Changes to existing log formats in services not yet onboarded to the shared
  middleware — migration is opt-in per service.

## Success Metrics

- MTTR for multi-service incidents: target reduction from ~50 minutes to
  under 15 minutes within 6 weeks of full rollout (measured via incident
  retrospective data).
- Middleware adoption: all 8 internal HTTP services onboarded within 4 weeks
  of library release (tracked by presence of `request_id` in each service's
  log output in production).
- Zero log-injection incidents attributable to unsanitised `X-Request-ID`
  passthrough post-launch, measured over a 90-day window.
