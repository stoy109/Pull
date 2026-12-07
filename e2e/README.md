# Running Pull end to end

Use Node 24+, npm and a running Linux Docker engine. From the repository root run:

```sh
npm ci
npx --no-install playwright install chromium
npm run e2e:start
npm run e2e
```

On Linux CI, use `playwright install --with-deps chromium`. The pinned Supabase CLI starts the `pull-playwright` Docker project and applies the repository migrations. It uses ports 55420–55424 and the app uses 3417. The local mailbox captures signup and recovery codes. No linked Supabase project or hosted credentials are needed. Each account has a random address under `example.test`. Browser storage states live in memory. The KYC fixture is a one-pixel image.

The runner obtains credentials from the dedicated CLI project, checks its API address and fixes both build-time and runtime environment variables. It makes a fresh production build in `.next` and launches a new loopback-only server. Stop an existing production server using that build directory first. Use `npm run e2e -- --grep "KYC"` for one scenario, or `npm run e2e:public` for the desktop and mobile public tests with Docker offline. An unavailable stack fails the full command.

The suite exercises account lifecycle and role boundaries, dashboards, pool and catalog transactions, recruitment, KYC, storefront sharing, Realtime, CSP and service-worker navigation. Most mutations use the UI. The tests use a worker RPC for the second completion acknowledgement and an admin RPC to resolve deadlines. Fixture writes advance only the test pool deadline and insert a notification after the browser subscribes. The QR check compares the rendered image with the saved absolute storefront URL.

## Database tests

With the stack running, `npm run test:db` runs `supabase/tests/db/*.test.mjs` directly against its Postgres (port 55422). The tests act as users the same way PostgREST does: they set the JWT claims and switch to the `authenticated` or `anon` role inside a transaction. They cover RLS and grants, metrics deduplication, account deletion, and concurrent pool joins, job acceptances and digest claims. The helper refuses any host other than localhost, so it can never touch a hosted project. CI runs them after the e2e suite so their fixtures do not appear in e2e pages.

The stack applies the same migrations as production, and `start-stack.mjs` lists them with `supabase migration list --local` so a missing or malformed migration fails early.

## Stopping

To stop the dedicated stack while retaining it, use:

```sh
npx --no-install supabase stop --workdir e2e
```

To discard its synthetic data as well, use `npx --no-install supabase stop --workdir e2e --no-backup`. CI uses a fresh GitHub-hosted runner and disposes of this stack after the suite. Playwright prints failed assertions and writes local diagnostics under `test-results/`.
