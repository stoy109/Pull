# Changelog

Notable changes to Pull. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

Pull is deployed continuously from `master` and does not publish versioned releases. Entries are grouped by the date they reached `master`, newest first. Pull request numbers link to [Woot-Studio/Pull](https://github.com/Woot-Studio/Pull/pulls).

## 2026-12-07

Remediation of the independent project audit. Migration `202612070001_integrity_privacy_hardening.sql`. Hosted projects that recorded the removed `20260723` migration must run `npx supabase migration repair --status reverted 20260723` before `db push`.

### Security
- Every page that handles a password or one-time code (sign-in, register, password reset, email and phone verification) now renders per request with the nonce CSP. Only five prerendered pages without input keep `'unsafe-inline'` scripts, and `npm run verify:rendering` fails CI if that split drifts.
- Sign-in, sign-up, password reset and OTP endpoints are rate limited per email address and per client IP. Passwords must be 8 to 72 bytes (set the same minimum in the hosted Supabase Auth settings), and auth errors no longer echo provider messages.
- Suspended accounts lose direct reads and writes through restrictive RLS policies.
- The activity log is written only by the database; the client-callable `record_current_activity` RPC and the `/api/worker/activities` route are removed. The legacy `create_job_posting` and `create_supplier_offer` RPCs are dropped.
- Storefront views and contact clicks count each viewer once per day, never count the owner and stop at a daily cap.
- Realtime subscriptions are filtered to the signed-in user's rows.

### Added
- Self-service account deletion from each workspace's settings page.
- Retention: a daily job deletes old logs, read notifications and decided KYC files (`/api/maintenance/retention`, `KYC_RETENTION_DAYS`).
- `GET /api/health` and structured server error reports (`ERROR_REPORT_WEBHOOK_URL`).
- Database integration tests (`npm run test:db`) for RLS, grants, metrics, account deletion and concurrency, run in CI after the e2e suite.
- A privacy policy and terms of use written for Indonesian law (UU PDP), the MIT license, issue and pull request templates, architecture decision records and a threat model.

### Fixed
- Members can leave a pool and owners can delete one again. Both RPCs logged an audit event (`pool.left`, `pool.deleted`) that the `activity_logs` check constraint did not allow, so every call failed. A database test now checks every event type the SQL writes against the constraint.
- A pool the user owns or joined no longer appears twice on the pools page (once under "Pool terbuka").
- A worker who withdrew an application can apply to the same job again.
- Overlapping email digest runs can no longer send the same notification twice.
- The local Supabase stack starts with the pinned CLI: a malformed migration version (`20260723`) was removed and the config keys were updated.
- Static pages (`/privacy`, `/terms`, `/showcase`, onboarding) are prerendered again. The root 404 page no longer forces every route to render per request.

### Changed
- The worker area is served by App Router pages instead of a client-side React Router app; `react-router-dom` is removed.
- Dead modules (unused UMKM jobs and pools pages, collaboration, activity feed, postal lookup) are removed.
- The CodeQL action is pinned to a commit SHA.

## 2026-12-05

### Security
- The Content-Security-Policy is now enforced. Routes rendered per request (signed-in areas, public UMKM profiles, dynamic onboarding steps) use a per-request nonce with `'strict-dynamic'` instead of `'unsafe-inline'` scripts; prerendered pages keep the static policy. Removed unused `blob:` images and `data:` fonts, set `frame-src 'none'` and `base-uri 'none'`, and allowed HTTPS images for owner-supplied logos and product photos and OpenStreetMap tiles in `connect-src` for the service worker.
- The 404 page renders per request, so an unknown URL under a nonce route still runs its scripts.
- Baseline security headers moved from `vercel.json` to `next.config.ts`, so they also apply outside Vercel.
- Admin KYC review re-checks the stored file. A user could upload any content labelled as PNG, JPEG or PDF straight to their Storage folder and register it with `submit_kyc_record`, skipping the upload check. Such files now get no signed link and the approve action refuses them.
- Changing the phone number through `auth.updateUser` metadata no longer keeps the WhatsApp verification of the previous number. Migration `202612050001`.
- Users can no longer delete KYC documents that a submission references. Migration `202612050001`.
- Added `npm run verify:security`, a local-only check of RLS, RPC and Storage boundaries.
- KYC uploads (worker and supplier) now check the file's leading bytes as well as its declared type, so a file can no longer be stored under a PDF, JPEG, or PNG type it does not match. Both upload actions share one validator in `lib/kyc/document-file.ts`. (#27)
- The daily digest cron endpoint compares its bearer secret in constant time. (#27)
- A Content-Security-Policy is now sent in report-only mode.
- Patched `react-router-dom` (7.18.4 → 7.18.7, GHSA-2rq8-3rm6-2w8f and GHSA-qhgm-jj2j-75wj) and `cross-spawn` (dev tooling). `npm audit` now reports no vulnerabilities. (#22)

### Performance
- Route transitions use a short CSS fade instead of GSAP timelines, and the `gsap` dependency is removed. (#23)
- The auth slideshow crossfades with CSS and loads slide images only when they are shown on desktop. Mobile auth pages no longer download slide images. (#23)
- Gzipped JS on the login and register pages dropped from 218 KiB to 189 KiB, about 13% less. Both figures come from local production builds. (#23)

### Fixed
- Workers can save their job preferences again. The `worker_preferences` RLS policies called `current_active_role()`, which `authenticated` may not execute, so every save failed. Migration `202612050002`.
- The auth proxy now returns the response that carries refreshed session cookies. It used to return the response created before the token refresh, so the rotated refresh token never reached the browser.
- The service worker returns an explicit offline page instead of a cached `/` that could be stale or for another role. It also stops precaching `/`, cleans up only its own old caches, and `/sw.js` is no longer routed through the auth proxy. (#22)
- Error boundaries use the stable `retry()` API, so "Coba lagi" refetches server data. (#22)
- The UMKM dashboard banner no longer says "0 pelamar menunggu ditinjau". It links to the jobs list when applicants are waiting. (#22)

### Changed
- Next.js and `eslint-config-next` updated to 16.4.6. (#22)
- CI now runs `npm run build` on every pull request. (#22)
- `@supabase/supabase-js` updated to 2.120.0 and `lucide-react` to 1.85.0. (#26)

### Documentation
- Rewrote the README as project documentation: problem, roles, architecture, setup, deployment, and known limitations. (#21)

## 2026-11-27 – 2026-12-04
- Polished onboarding and the public `/showcase` page.
- PWA home-screen icons now use the Pull logo.

## 2026-10-18

### Added
- Daily e-mail digest for unread notifications. It is sent through Resend when `RESEND_API_KEY` and `EMAIL_FROM` are configured and scheduled by Vercel Cron.
- Notification triggers for job applications, pool events, new jobs for workers, and pool demand for suppliers.
- Scheduled resolution of pools whose deadline has passed.
- QA suites under `scripts/qa/` for sessions, RLS, realtime, validation, and notifications.

### Security
- Hardened auth boundaries: roles are resolved from trusted sources, and RPC execute grants are revoked from `public` and `anon`. (#4)
- Baseline security headers in `vercel.json`, CodeQL scanning, and Dependabot.
- Phone verification is hidden until an SMS provider is configured.

### Changed
- TypeScript is pinned to 5.x so ESLint can run.

## 2026-08-15
- Removed Google OAuth login.
- Fixed npm audit findings.

## 2026-07-11 – 2026-07-23
- Initial platform: design system, auth and onboarding, and role-based dashboards for UMKM, workers, suppliers, and administrators.
- Supabase-backed role flows: job postings and applications, purchasing pools, supplier catalog and offers, KYC submission and review, ratings, and public UMKM profiles.
- Admin activity monitoring and the impact dashboard.
