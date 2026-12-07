# 0001. The database enforces authorization

- Status: Accepted
- Date: 2026-07-23 (recorded 2026-12-07)

## Context

The browser talks to Supabase directly with the publishable key: Auth, Realtime, Storage and, in places, PostgREST. Any check that lives only in a Next.js page or Server Action can be skipped by calling Supabase from a script with the user's own session.

## Decision

- Row Level Security is enabled on every table in `public`. Policies decide what each role can read.
- Every multi-step or cross-user write goes through a `SECURITY DEFINER` RPC that derives the caller from `auth.uid()`, re-checks the active role and account status, validates input, pins `search_path = ''`, and is granted only to the roles that need it.
- Suspended accounts are cut off by restrictive policies on every table except `profiles`, so the app can still show the suspension page.
- `supabase/tests/db/` asserts these properties against a real database in CI.

## Consequences

- Next.js checks (`lib/auth/access.ts`) are for routing and UX, not security.
- Business rules live in SQL, which is harder to unit test. The database tests and the e2e suite cover the main flows.
- Every new function needs explicit `revoke`/`grant` statements; the grants test fails when one is missing.
