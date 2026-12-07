# Contributing to Pull

Thanks for helping improve Pull. This guide covers the workflow and the checks a change needs before it can merge. For setup, see [Getting started](README.md#getting-started) in the README.

## Workflow

1. Branch from the latest `master`:

   ```bash
   git fetch origin
   git switch -c <type>/<short-description> origin/master
   ```

   Use a prefix that matches the change, for example `fix/`, `feat/`, `perf/`, `security/`, `docs/`, `ci/`, or `chore/`.

2. Keep each pull request to one logical change. Separate refactors from behaviour changes.
3. Write [Conventional Commits](https://www.conventionalcommits.org/):

   ```text
   fix(pwa): serve an explicit offline page instead of a stale cached root
   security: verify KYC upload content by file signature
   perf: lighten route transitions and auth slideshow
   ```

   Explain *why* in the body when the reason is not obvious from the diff.
4. Open a pull request against `master`. Describe what changed, how you verified it, and anything you could not verify.
5. Merge only after CI, CodeQL, and the Vercel preview pass. Do not force-push shared branches or rewrite history on `master`.

## Required checks

CI runs this sequence on Node 24. Run it locally before you push:

```bash
npm ci
npm run lint
npx next typegen
npm run typecheck
npm test
npm run build
npm run verify:rendering
```

CI also runs the Playwright suite and the database tests (`npm run e2e:start`, `npm run e2e`, `npm run test:db`) on a fresh local Supabase stack. Run them locally when you change pages, Server Actions or SQL; they need Docker. See [`e2e/README.md`](e2e/README.md).

`npm run build` works without Supabase credentials. If it fails only on your machine, check `.env.local` before you change code.

## Tests

- Unit tests use the Node test runner with `--experimental-strip-types`. They live next to the code as `*.test.mjs` and import `.ts` modules directly, for example `lib/kyc/document-file.test.mjs`.
- **Add every new test file to the `test` script in `package.json`.** The runner only executes the files that script lists.
- Database behaviour (RLS, grants, RPC rules, concurrency) is tested in `supabase/tests/db/*.test.mjs`, which `npm run test:db` picks up automatically. Add a test there for every new RPC or policy.
- Keep pure logic (validation, parsing, filtering) in plain modules under `lib/` or `features/*/` so it can be tested without Next.js or Supabase.
- The role-verification (`npm run verify:*`) and QA (`npm run qa:*`) scripts run against a real Supabase project and create data. Use a local stack or a dedicated test project, **never production**, and run the cleanup commands afterwards. See [`scripts/qa/README.md`](scripts/qa/README.md).

## Database changes

- Add a new timestamped file under `supabase/migrations/`. Never edit a migration that has already been applied.
- Enable Row Level Security on every new table.
- For every `SECURITY DEFINER` function:
  - set `search_path` explicitly;
  - `revoke all ... from public, anon` (and from `authenticated` when the app should not call it directly);
  - grant `EXECUTE` only to the roles that need it.
- Derive the caller from `auth.uid()` inside RPCs. Never trust a user ID passed from the client.
- Write audit events (`activity_logs`) inside the database, in the RPC or a trigger. Clients have no insert access.
- Name migrations `YYYYMMDDNNNN_description.sql` (twelve digits). Other version formats break `supabase db push`.
- Test with `npx supabase db reset --local` before you open the pull request.

## Security expectations

- Make authorization decisions on the server, from the profile role or `app_metadata`. `user_metadata` is writable by the user and must not be the only source of a role.
- Validate all form and API input on the server, including file uploads. Check content, not only the declared MIME type.
- Never commit `.env*.local` files, service-role keys, or real user data.
- Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md). Do not open public issues for them.

## UI changes

- Keep the existing visual language: colours, typography, spacing, and Indonesian copy.
- Check mobile widths and keyboard focus states. Respect `prefers-reduced-motion` for any animation.
- Prefer Server Components. Add `"use client"` only where interactivity requires it.
