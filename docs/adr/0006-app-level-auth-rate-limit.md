# 0006. Rate-limit auth Server Actions in Postgres, keyed by a hashed IP

- Status: Accepted
- Date: 2026-12-07

## Context

Supabase Auth limits requests per client IP, but Pull calls Auth from Server Actions, so Supabase sees the server's address for every visitor. Its per-IP limits then either throttle everyone together or nobody effectively.

## Decision

`lib/security/rate-limit.ts` counts attempts per action and visitor in `request_rate_limits` through `consume_rate_limit()`, using fixed windows (sign-in and OTP verify: 10 per 5 minutes; sign-up, password reset and OTP resend: 5 per hour). The key is an HMAC of the action and client IP with `VIEWER_HASH_SECRET`, so no IP is stored and a caller cannot target another visitor's bucket. The limiter fails open if the database call fails.

## Consequences

- One extra database round trip per auth attempt.
- Visitors behind one shared IP (an office or carrier NAT) share a budget.
- A distributed attack from many IPs is not stopped by this layer; Supabase's global limits and the hosting provider's protections still apply.
