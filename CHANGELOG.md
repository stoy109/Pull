# Changelog

Notable changes to Pull. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

Pull is deployed continuously from `master` and does not publish versioned releases. Entries are grouped by the date they reached `master`, newest first. Pull request numbers link to [stoy109/Pull](https://github.com/stoy109/Pull/pulls).

## 2026-12-05

### Security
- KYC uploads (worker and supplier) now check the file's leading bytes as well as its declared type, so a file can no longer be stored under a PDF, JPEG, or PNG type it does not match. Both upload actions share one validator in `lib/kyc/document-file.ts`. (#27)
- The daily digest cron endpoint compares its bearer secret in constant time. (#27)
- A Content-Security-Policy is now sent in report-only mode.
- Patched `react-router-dom` (7.18.4 → 7.18.7, GHSA-2rq8-3rm6-2w8f and GHSA-qhgm-jj2j-75wj) and `cross-spawn` (dev tooling). `npm audit` now reports no vulnerabilities. (#22)

### Performance
- Route transitions use a short CSS fade instead of GSAP timelines, and the `gsap` dependency is removed. (#23)
- The auth slideshow crossfades with CSS and loads slide images only when they are shown on desktop. Mobile auth pages no longer download slide images. (#23)
- Gzipped JS on the login and register pages dropped from 218 KiB to 189 KiB, about 13% less. Both figures come from local production builds. (#23)

### Fixed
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
