# Architecture decision records

Each record explains one decision that shapes the code, why it was made, and what it costs. Add a new numbered file when a decision changes; mark the old one as superseded instead of editing it.

| ADR | Decision | Status |
| --- | --- | --- |
| [0001](0001-database-enforces-authorization.md) | The database enforces authorization (RLS and security-definer RPCs) | Accepted |
| [0002](0002-nonce-csp-and-rendering-split.md) | Nonce CSP on every per-request page; prerender only pages without input | Accepted |
| [0003](0003-server-authored-audit-log.md) | Only the database writes the audit log | Accepted |
| [0004](0004-app-router-worker-area.md) | The worker area uses App Router pages, not React Router | Accepted |
| [0005](0005-retention-and-account-deletion.md) | Fixed retention periods and self-service account deletion | Accepted |
| [0006](0006-app-level-auth-rate-limit.md) | Rate-limit auth Server Actions in Postgres, per hashed email and IP | Accepted |
