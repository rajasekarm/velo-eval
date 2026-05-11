<!--
DEFICIENCY DOCUMENTATION (calibration anchor = bad)

This EDD is deliberately deficient. Specific deficiencies to stress the rubric:

  1. decision_explicitness: No ADR-style decisions recorded. "We could store
     flags in Postgres or in a config file" is stated but never resolved.
     Reader cannot determine what storage backend was chosen or why.

  2. coverage_of_acceptance_criteria: The PRD acceptance criteria (gradual
     percentage rollout, instant kill-switch, per-user override, audit log)
     are not systematically traced to implementation tasks. Only "we need a
     toggle" is mentioned in passing.

  3. contract_specificity: No API schema, no response types, no field names.
     The "flag evaluation endpoint" is described as "returns whether the flag
     is on or off" with no further specification of request or response shape.

  4. tradeoff_visibility: Two storage approaches are named ("database" vs
     "flat file") but no analysis of read latency, consistency guarantees,
     operational complexity, or rollback risk is provided. The section ends
     with "we'll decide later."

A judge scoring this on those four rubric dimensions should assign 1–2 per
dimension (overall <= 2).
-->

# EDD — Feature Flag Rollout System

## Overview

We need a feature flag system so we can roll out new features gradually without
deploying new code each time. This document explains how we will build it.

## Architecture

There will be a service that stores flags. The API will call this service to
check if a flag is on or off. We might store flags in Postgres or we could use
a YAML config file that gets deployed with the app. We need to decide which is
better. The flag evaluation will happen at request time.

## Flag Storage

We should store the flags somewhere. A database makes sense because we can
update flags without redeploying. But a config file is simpler. We will figure
out the right approach during implementation. Either way, flags need a name and
a value.

## API

There will be an endpoint that returns whether a flag is on or off. The frontend
and backend teams should coordinate to understand what the response looks like.

## Rollout

We want to roll out to a percentage of users. The details of how we pick which
users are in the percentage are TBD. We might hash the user ID or just use
random numbers.

## Kill Switch vs Database vs Config File

We could do a kill switch using the database or we could do it via config file
redeploy. Both approaches have pros and cons. We'll figure it out.

## Next Steps

- Backend team implements the flag storage
- Backend team builds the evaluation endpoint
- Frontend team integrates the SDK
- QA tests it
