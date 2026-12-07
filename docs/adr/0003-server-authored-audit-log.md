# 0003. Only the database writes the audit log

- Status: Accepted
- Date: 2026-12-07

## Context

The admin monitoring view reads `activity_logs`. An RPC (`record_current_activity`) and an API route let the browser write arbitrary events for its own account, so a user could forge or flood their own history and hide real actions among fake ones.

## Decision

Audit events are written only inside the database: by the RPC that performs the action, or by a trigger (for example role and status changes on `profiles`). The client-callable RPC and route are removed, and clients have no insert grant on `activity_logs`.

## Consequences

- Every new RPC that changes state should insert its own event.
- Client-only events (for example "opened a page") are no longer recorded. Sign-ins and presence still are, through dedicated RPCs that record fixed event types.
