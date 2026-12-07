# Security Policy

## Supported versions

Only the latest production deployment of the Pull platform (`pull-phi.vercel.app`) is maintained. Older deployments and forks are out of scope.

## Reporting a vulnerability

Please report suspected security issues **privately** — do not open a public issue:

- **Email:** [halo@pull.id](mailto:halo@pull.id) — subject `[SECURITY] <short summary>`
- **GitHub:** open a [private vulnerability report](https://github.com/Woot-Studio/Pull/security/advisories/new) (Security tab → *Report a vulnerability*)

You can expect an acknowledgement within **3 working days**. A useful report includes:

- a description of the issue and its impact,
- reproduction steps or a proof of concept,
- the affected URL/commit, if known.

Valid reports will be credited in the release notes unless you prefer to stay anonymous.

## Scope

**In scope:** the Pull web app served from `pull-phi.vercel.app`, its build pipeline, and the code in this repository.

**Out of scope:** third-party services (Vercel, Supabase, GitHub), the separate landing page (`pull-landing-page.vercel.app`), social engineering, and volumetric/denial-of-service testing.

## Hardening notes

- **Headers.** Baseline security headers are sent from [`next.config.ts`](./next.config.ts) on every response, and `x-powered-by` is disabled.
- **Content-Security-Policy.** Enforced, built by [`lib/security/content-security-policy.ts`](./lib/security/content-security-policy.ts). Every page rendered per request, including all pages that handle passwords or one-time codes, gets a per-request nonce with `'strict-dynamic'`. Only the five prerendered pages without input (`/privacy`, `/terms`, `/showcase`, `/onboarding`, `/onboarding/pilih-peran`) keep `'unsafe-inline'` scripts, because they cannot carry a nonce. `npm run verify:rendering` fails CI if that split drifts. `connect-src` is limited to the app, the configured Supabase project and OpenStreetMap tiles. To stop enforcing while investigating a regression, set `CSP_HEADER` in that file to `Content-Security-Policy-Report-Only`.
- **Database.** RLS is enabled on every `public` table. Suspended accounts are cut off by restrictive policies. Security-definer RPCs pin `search_path` and revoke `EXECUTE` from `anon` except for the public storefront functions and `consume_rate_limit`. The audit log is written only by the database. [`supabase/tests/db/`](./supabase/tests/db/) asserts these properties in CI, along with concurrency limits on pools, job quotas and the email digest.
- **Abuse limits.** Sign-in, sign-up, password reset and OTP endpoints are rate limited per email address and per client IP (both hashed with a server secret). Storefront metrics count each viewer once per day and ignore the owner.
- **Cron endpoints** (`/api/notifications/digest`, `/api/maintenance/retention`) require `Authorization: Bearer <CRON_SECRET>`, compared in constant time, and return 503 when the secret is not configured.
- **Personal data.** KYC files sit in a private bucket, are served only through short-lived signed URLs after their bytes are re-checked, and are deleted after the retention period. Users can delete their own account. See the [privacy policy](./app/(public)/privacy/page.tsx) and [`docs/threat-model.md`](./docs/threat-model.md).
- **Supply chain.** Dependabot updates npm packages and GitHub Actions weekly, Actions are pinned to commit SHAs, and CodeQL scans every pull request.

## Known gaps

- The admin workspace does not yet require a second factor, although TOTP is enabled in Supabase Auth.
- There is no hosted error tracker; server errors are logged and optionally sent to a webhook.
