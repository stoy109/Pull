# 0002. Nonce CSP on every per-request page; prerender only pages without input

- Status: Accepted
- Date: 2026-12-07

## Context

A nonce-based Content-Security-Policy blocks injected scripts, but a prerendered page is built once and cannot carry a per-request nonce, so it needs `'unsafe-inline'` scripts. Before this decision the sign-in, register and password-reset pages were prerendered and therefore ran under the weaker policy, exactly where an injected script would do the most harm. Separately, calling `connection()` in the root `not-found.tsx` made every route dynamic, including pages that should be static.

## Decision

- Pages that accept credentials or codes render per request (`app/(auth)/layout.tsx` calls `connection()`) and get the nonce policy from `proxy.ts`.
- Only pages without input are prerendered: `/privacy`, `/terms`, `/showcase`, `/onboarding`, `/onboarding/pilih-peran`. They get the static policy from `next.config.ts`.
- `lib/security/content-security-policy.ts` is the single list of both groups. `scripts/verify-rendering.mjs` compares it with the build's prerender manifest and fails CI on any mismatch.

## Consequences

- Auth pages cost a server render per request instead of a CDN hit.
- A new route must be added to one of the lists; CI tells you when you forget.
