<!--
DEFICIENCY DOCUMENTATION (calibration anchor = bad)

This code review is deliberately deficient. Specific deficiencies:

  1. signal_to_noise: The review is dominated by style preferences and
     personal opinions ("I would have written this differently", "the name
     feels off"). The one real correctness issue — that the logger's
     `extra` dict is mutated across concurrent requests, causing context
     bleed between log lines — is never identified. Noise dominates signal.

  2. severity_categorization: All comments are presented at the same level.
     There is no blocking/medium/low tiering. The reader cannot tell what
     must be fixed before merge versus what is optional polish.

  3. actionability: Comments like "the JSON formatting seems heavy" and
     "maybe restructure the module" give no concrete path forward. No code
     examples, no specific alternative shown, no measurable criterion for
     "done."

  4. scope_respect: The reviewer flags the absence of a log aggregation
     pipeline and the choice of structlog over stdlib logging — both of
     which are architectural decisions outside this PR's scope. No
     acknowledgement that these are out-of-scope concerns.

A judge scoring this on those four rubric dimensions should assign 1–2 per
dimension (overall <= 2).
-->

# Code Review — PR #2301

Looked through the structured logger refactor. Some thoughts:

- I'm not sure I agree with switching to structlog. The standard library
  `logging` module is perfectly fine and everyone already knows it. This feels
  like unnecessary churn.
- The module is getting large. Might be worth splitting it into smaller files
  at some point.
- `emit_log` is not a great name. Something like `write` or `send` would feel
  more natural to me personally.
- The JSON serialisation adds overhead on every log call. Seems like it could
  be slow, but I haven't measured it.
- We should probably have a log aggregation pipeline set up before we change
  the log format — otherwise the new JSON output won't be parsed correctly
  downstream. (Note: that's a separate infrastructure project.)
- There are a lot of keyword arguments in the constructor. Consider using a
  config dataclass instead, or maybe a builder pattern.
- LGTM I guess. Merge whenever.
