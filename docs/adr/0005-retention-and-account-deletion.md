# 0005. Fixed retention periods and self-service account deletion

- Status: Accepted
- Date: 2026-12-07

## Context

Indonesia's personal data protection law (UU PDP) requires a purpose-limited retention period and lets people ask for their data to be deleted. Pull stored KYC documents, logs and notifications indefinitely and had no way to delete an account.

## Decision

- `purge_expired_records()` runs daily (pg_cron, and the Vercel cron calls it too). It deletes activity and contact logs after 400 days, read notifications after 180 days, engagement hashes after 30 days and rate-limit rows after 1 day.
- `/api/maintenance/retention` deletes KYC files `KYC_RETENTION_DAYS` (default 90, minimum 30) after the admin decision and marks the submission row; the decision itself is kept.
- `delete_current_account()` removes the user's KYC documents, then deletes the auth user, which cascades to everything they own. If records that a counterparty depends on (orders, payments) block the cascade, the profile is anonymised and suspended instead, and the server bans the auth user. Admins and users with open orders, accepted jobs or open pools must finish those first.

## Consequences

- Admins can no longer open a KYC document after the retention period.
- Order and payment history survives deletion in anonymised form, so the other party keeps their records.
