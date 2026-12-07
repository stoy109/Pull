# Threat model

This model covers the Pull web app, its Supabase project and the Vercel deployment. It lists what an attacker would want, where trust changes hands, and which control addresses each threat. Review it when a feature adds a new kind of personal data, a new public endpoint or a new role capability.

Last reviewed: 2026-12-07.

## Assets

| Asset | Why it matters |
| --- | --- |
| KYC documents (identity and business papers) | Most sensitive personal data; enables identity theft. |
| Contact data (email, WhatsApp numbers, addresses, coordinates) | Enables spam, fraud and physical targeting. |
| Accounts and sessions | Control over a business storefront, orders and job postings. |
| Trust signals (verification level, ratings, profile views, contact counts) | Drive who gets hired and who gets orders; worth faking. |
| Pool, order and job state | Money and labour commitments between users. |
| Admin capabilities | KYC approval and account suspension for everyone. |
| Service-role key and cron secret | Bypass RLS entirely. |

## Actors

- **Anonymous visitor**: reads public storefronts and the legal pages, can sign up.
- **Signed-in user** (UMKM, pekerja, supplier): may be malicious and may call Supabase directly with their own session, skipping the UI.
- **Admin**: trusted, but their account is a high-value target.
- **External services**: Supabase, Vercel, Resend, OpenStreetMap.

## Trust boundaries

1. **Browser → Next.js** (pages, Server Actions, route handlers). Input is untrusted.
2. **Browser → Supabase** directly with the publishable key and the user's JWT (Auth, PostgREST, Realtime, Storage). Only RLS, grants and RPC checks apply here.
3. **Next.js → Supabase** with the user's session, or with the service-role key in the cron routes and the account-deletion fallback.
4. **Vercel Cron → route handlers**, authenticated with `CRON_SECRET`.
5. **Supabase → Resend** for the email digest.

## Threats and mitigations

| # | Threat (STRIDE) | Mitigation | Verified by |
| --- | --- | --- | --- |
| T1 | A user reads or edits another user's rows by calling PostgREST directly (Information disclosure, Tampering) | RLS on every table; writes through security-definer RPCs that use `auth.uid()` ([ADR 0001](adr/0001-database-enforces-authorization.md)) | `supabase/tests/db/security.test.mjs`, `npm run verify:security`, e2e role tests |
| T2 | A user picks the admin role or changes role after onboarding (Elevation of privilege) | `set_own_role` allows `umkm`, `pekerja`, `supplier` once; admin comes only from trusted app metadata | `verify:security`, e2e onboarding |
| T3 | A suspended user keeps using a still-valid session (Elevation of privilege) | Restrictive RLS policies require an active account; RPCs re-check status | `security.test.mjs` |
| T4 | Stolen or forged KYC documents (Information disclosure, Spoofing) | Private bucket, owner-only uploads, admin access through short-lived signed URLs, byte-level type checks at upload and at review, deletion after the retention period | `lib/kyc/*.test.mjs`, e2e KYC flow |
| T5 | Credential stuffing or OTP guessing (Spoofing) | Per-account and per-IP rate limits on every auth Server Action ([ADR 0006](adr/0006-app-level-auth-rate-limit.md)), Supabase Auth limits, 8-character minimum password, generic error messages | `security.test.mjs` (rate limit) |
| T6 | Script injection steals sessions on credential pages (Tampering) | Nonce CSP with `'strict-dynamic'` on every per-request page, including all credential pages ([ADR 0002](adr/0002-nonce-csp-and-rendering-split.md)); React escaping | `verify:rendering`, CSP unit tests, e2e CSP checks |
| T7 | Faked trust signals: inflated views or contact counts, self-reviews (Tampering) | Views and contacts deduplicated per viewer and day, owner excluded, daily cap; ratings only after a completed job or order | `metrics.test.mjs` |
| T8 | Race conditions oversubscribe a pool or a job quota (Tampering) | Row locks (`FOR UPDATE`) in `join_pool` and `set_application_status` | `concurrency.test.mjs` |
| T9 | Forged or flooded audit trail hides real actions (Repudiation) | Only the database writes `activity_logs` ([ADR 0003](adr/0003-server-authored-audit-log.md)) | `security.test.mjs` |
| T10 | Anyone triggers the cron endpoints (Elevation of privilege, Denial of service) | Bearer `CRON_SECRET` compared in constant time; 503 when unset | `lib/security/cron-auth.test.mjs` |
| T11 | Duplicate digest emails from overlapping runs (Denial of service to the inbox, provider cost) | Claims with `FOR UPDATE SKIP LOCKED` and a lease | `concurrency.test.mjs` |
| T12 | Realtime leaks other tenants' activity timing (Information disclosure) | Subscriptions filtered to the user's own rows; RLS also applies to Realtime | `lib/realtime/subscriptions.test.mjs` |
| T13 | Service-role key leaks to the browser (Elevation of privilege) | Used only in server-only modules, never `NEXT_PUBLIC_`; regular routes do not need it | Code review, `server-only` imports |
| T14 | Personal data kept longer than needed (Compliance) | Retention job and account deletion ([ADR 0005](adr/0005-retention-and-account-deletion.md)) | `workflows.test.mjs` |
| T15 | Clickjacking and MIME sniffing (Tampering) | `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff` | CSP unit tests |
| T16 | Vulnerable dependencies or a compromised GitHub Action (Tampering) | Dependabot, `npm audit` clean, Actions pinned to SHAs, CodeQL on every PR | CI |

## Accepted risks and open items

- **Admin MFA** is available (TOTP) but not required. An admin password compromise gives KYC access. Requiring `aal2` for `/admin` is the next step.
- **Payments** happen outside Pull. Disputes are between users; Pull keeps the order record only.
- **WhatsApp verification** depends on an SMS provider that is not configured in production yet, so few accounts carry that trust signal.
- **Error monitoring** relies on logs and an optional webhook; there is no alerting on error rates.
- **Distributed brute force** across many IPs is limited only by Supabase's global Auth limits.
