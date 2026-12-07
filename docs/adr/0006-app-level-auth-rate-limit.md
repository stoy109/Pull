# 0006. Rate-limit auth Server Actions in Postgres, per hashed email and IP

- Status: Accepted
- Date: 2026-12-07

## Context

Supabase Auth limits requests per client IP, but Pull calls Auth from Server Actions, so Supabase sees the server's address for every visitor. Its per-IP limits then either throttle everyone together or nobody effectively.

## Decision

`lib/security/rate-limit.ts` counts attempts in `request_rate_limits` through `consume_rate_limit()`, using fixed windows and two keys per attempt:

- **per email address**, against guessing one account's password or code: sign-in and OTP verify 10 per 5 minutes; password reset and OTP resend 5 per hour;
- **per client IP**, a looser cap against credential stuffing across many addresses: sign-in and OTP verify 60 per 5 minutes; sign-up, password reset and OTP resend 20 per hour.

An attempt must pass both. Keys are HMACs of the action and the email or IP with `VIEWER_HASH_SECRET`, so neither is stored and a caller cannot target another visitor's bucket. The limiter fails open if the database call fails.

An earlier version keyed only by IP with the strict limits; the e2e suite, which signs in about two dozen accounts from one address, showed that it would also lock out everyone behind a shared office or campus IP.

## Consequences

- One or two extra database calls (run in parallel) per auth attempt.
- Visitors behind one shared IP share the looser per-IP budget.
- An attacker can lock one account's sign-in for five minutes by failing on purpose. That is the accepted cost of stopping password guessing.
- A distributed attack from many IPs is not stopped by this layer; Supabase's global limits and the hosting provider's protections still apply.
