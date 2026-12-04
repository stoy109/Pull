<div align="center">
  <img src="docs/assets/brand/pull-logo.svg" alt="Pull logo" width="140" />
  <h1>Pull</h1>
  <p><strong>Buy together. Hire locally. Build trust.</strong></p>
  <p>Pull is a multi-role platform that connects Indonesian UMKM, local workers, and suppliers in one workspace — from collective purchasing and local hiring to supplier operations and reputation.</p>
  <p>
    <a href="https://pull-phi.vercel.app/"><strong>Live demo</strong></a>
    ·
    <a href="#getting-started">Getting started</a>
    ·
    <a href="#architecture">Architecture</a>
    ·
    <a href="SECURITY.md">Security</a>
  </p>
  <p>
    <a href="https://github.com/stoy109/Pull/actions/workflows/ci.yml"><img src="https://github.com/stoy109/Pull/actions/workflows/ci.yml/badge.svg?branch=master" alt="CI status" /></a>
    <a href="https://github.com/stoy109/Pull/actions/workflows/codeql.yml"><img src="https://github.com/stoy109/Pull/actions/workflows/codeql.yml/badge.svg?branch=master" alt="CodeQL status" /></a>
    <img src="https://img.shields.io/badge/Next.js-16-black" alt="Next.js 16" />
    <img src="https://img.shields.io/badge/TypeScript-5-3178C6" alt="TypeScript 5" />
    <img src="https://img.shields.io/badge/Supabase-Postgres%20%2B%20Auth-3FCF8E" alt="Supabase" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4" alt="Tailwind CSS 4" />
  </p>
</div>

## Contents

- [Overview](#overview)
- [Product preview](#product-preview)
- [Roles and capabilities](#roles-and-capabilities)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Repository structure](#repository-structure)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Database, auth, and security](#database-auth-and-security)
- [Testing and quality](#testing-and-quality)
- [Deployment](#deployment)
- [Status and limitations](#status-and-limitations)
- [Contributors](#contributors)
- [Documentation](#documentation)
- [License](#license)

## Overview

Small businesses usually handle purchasing, hiring, and reputation in separate channels: ingredient orders in chat groups, job openings in social posts, and trust built through word of mouth. Pull puts those workflows in one product, with a workspace for each side of the market.

| Workflow | What Pull provides |
| --- | --- |
| **Group buying** | UMKM create or join time-boxed pools for a supplier catalog item. When a pool reaches the supplier's minimum quantity, the supplier discount applies. |
| **Local hiring** | UMKM publish jobs with location, schedule, wage, and category. Workers filter opportunities, apply, and confirm completion. |
| **Supplier operations** | Suppliers maintain a catalog item, review pooled demand, send offers, fulfil orders, and track demand and finance. |
| **Trust and safety** | Private KYC documents, admin review, completion confirmations, ratings, and trust indicators. |
| **Public presence** | A public UMKM storefront with products, reviews, contact channels, payment preferences, and a shareable QR code. |

## Product preview

The screenshots below show the public deployment. They cover the sign-in experience and the public showcase; the authenticated role workspaces are described in [Roles and capabilities](#roles-and-capabilities).

<p align="center">
  <img src="docs/assets/screenshots/showcase.png" alt="Pull public showcase with feature cards, a three-step hiring workflow, and the technology stack" width="760">
</p>
<p align="center"><em>Public showcase — group buying, local hiring, and reputation.</em></p>

<p align="center">
  <img src="docs/assets/screenshots/login.png" alt="Pull sign-in page with an illustrated panel and email/password form" width="520">
  <img src="docs/assets/screenshots/login-mobile.png" alt="Pull sign-in page on a mobile viewport" width="220">
</p>
<p align="center"><em>Sign in on desktop and mobile.</em></p>

## Roles and capabilities

Pull has four persistent roles. The role is resolved from trusted app metadata and the `profiles` row, not from user-editable metadata alone. Each role gets its own workspace, navigation, and route guards.

| Role | Workspace | Primary capabilities |
| --- | --- | --- |
| **UMKM** | `/dashboard` | Create and join pools, publish jobs and review applicants, manage the public storefront, confirm completion and rate workers, notifications, settings, trust. |
| **Pekerja** | `/worker/dashboard` | Set matching preferences, browse jobs as a list or map, apply and withdraw, submit KYC, confirm completion, rate businesses, notifications. |
| **Supplier** | `/supplier` | Maintain a catalog item with price, stock, and discount threshold; review demand; send offers; process orders; read demand insights and finance summaries. |
| **Admin** | `/admin` | Monitor activity, manage users and account status, review KYC submissions, track impact and platform metrics. |

<details>
<summary><strong>UMKM workspace</strong></summary>

- **Pools** — create a pool from a supplier catalog item, join or leave, and track members and the deadline. The pool target follows the supplier's minimum discount quantity.
- **Jobs** — publish a job with category, location, schedule, wage, and description; review applicants; manage drafts; confirm completion.
- **Public storefront** — edit the business profile, products, reviews, payment methods, and contact channels. The public page lives at `/umkm/<slug>` and can be shared as a QR code.
- **Trust** — see completion confirmations and ratings, and rate workers after a completed job.
- **Inbox** — in-app notifications, realtime refresh, and per-type preferences.

</details>

<details>
<summary><strong>Pekerja workspace</strong></summary>

- **Matching** — save work status, minimum wage, categories, and radius; the worker dashboard uses those preferences to surface relevant jobs.
- **Map** — view job locations on a Leaflet/OpenStreetMap map and open a job from the map.
- **Applications** — apply with a short message, withdraw while the application is still in the sent state, and track status.
- **KYC** — upload an identity document to the private `kyc-documents` bucket; the file is visible to the owner and admins only.
- **Completion and ratings** — confirm completion from the worker side and rate the UMKM after both sides confirm.
- **Notifications** — in-app inbox and realtime updates.

</details>

<details>
<summary><strong>Supplier workspace</strong></summary>

- **Catalog** — one active catalog item per supplier (enforced by a unique index), with unit, price, stock, minimum order, category, description, and pool discount threshold.
- **Demand and offers** — see pools that match the catalog and send offers; track offer status.
- **Orders** — accept orders and update fulfilment until the goods are delivered.
- **Insights** — 7-day and 30-day demand trends from pool history.
- **Finance** — completed order value, pending value, and order history.
- **Store and KYC** — supplier identity, KYC status, trust indicators, and profile.

</details>

<details>
<summary><strong>Admin workspace</strong></summary>

- **Monitoring** — active users in the last 24 hours, today's activity, recent events, and role distribution.
- **Activity** — filter audit events by role and time range.
- **Users** — inspect accounts and suspend or reactivate them.
- **KYC** — review submitted documents through short-lived signed URLs.
- **Impact and metrics** — the proposal impact dashboard and platform KPIs.

</details>

## Architecture

Pull is a Next.js application on Vercel backed by Supabase. Server Components and Server Actions read and write through authenticated Supabase clients; the browser talks to Supabase Auth and Realtime directly. A private Storage bucket holds KYC documents, and an optional daily job sends notification digests through Resend.

```mermaid
flowchart LR
  subgraph Client["Browser / PWA"]
    UI["Next.js UI"]
    SW["Service worker"]
    Map["Leaflet map"]
  end

  subgraph Vercel["Vercel"]
    RSC["Server Components and Server Actions"]
    API["Route handlers: digest, presence, activities, contact"]
    Cron["Vercel Cron, daily 01:00 UTC"]
  end

  subgraph Supabase["Supabase"]
    Auth["Auth"]
    DB[("PostgreSQL with RLS, RPC, and triggers")]
    Storage["Storage: private KYC bucket"]
    Realtime["Realtime"]
  end

  Resend["Resend (optional)"]
  OSM["OpenStreetMap tiles"]

  UI --- SW
  UI --> RSC
  UI --> Auth
  UI <--> Realtime
  RSC --> DB
  RSC --> Auth
  API --> DB
  API --> Storage
  Cron --> API
  API -.-> Resend
  Map --> OSM
```

The main domain flow connects the three market sides:

```mermaid
flowchart LR
  UMKM["UMKM"] -->|creates| Pool["Group-buying pool"]
  Supplier["Supplier"] -->|catalog item and offer| Pool
  Pool -->|target reached| Order["Supplier order"]
  UMKM -->|publishes| Job["Job posting"]
  Worker["Pekerja"] -->|applies| Job
  Job -->|both sides confirm| Trust["Completion and ratings"]
```

## Tech stack

| Layer | Technology | Notes |
| --- | --- | --- |
| Framework | Next.js 16.4 (App Router) | Server Components, Server Actions, and Turbopack |
| UI | React 19.3, Tailwind CSS 4 | Shared UI in `components/` and feature components in `features/*/components` |
| Language | TypeScript 5.9 | Strict type checking with `tsc --noEmit` |
| Data and auth | Supabase | PostgreSQL, Auth, Storage, Realtime, RLS, and security-definer RPCs |
| Maps | Leaflet 1.9 + react-leaflet 5 | OpenStreetMap tiles |
| PWA | Web App Manifest + custom service worker | Installable shell, static/map caching, offline fallback |
| Email | Resend HTTP API | Optional daily notification digest |
| QR | `qrcode` | Public storefront QR card |
| Motion | GSAP | Route transitions and the sign-in slideshow |
| Tests | Node test runner, Playwright-driven QA | Unit tests plus real-browser QA suites |
| CI/CD | GitHub Actions, CodeQL, Dependabot, Vercel | Lint, typegen, typecheck, test, and build gates |

The design system lives in `app/globals.css` and `tailwind.config.ts`. The app loads Lato, Manrope, Bricolage Grotesque, and Geist Mono through `next/font` and exposes them as CSS variables. Semantic surface, text, border, and status tokens are available for new components alongside the brand palette.

## Repository structure

```text
app/
  (auth)/          Sign-in, registration, verification, password reset
  (protected)/     Role workspaces: /admin, /dashboard, /supplier, /worker
  (public)/        Showcase, onboarding, public storefront, legal pages
  api/             Digest, presence, worker activity, and contact routes
components/        Shared UI, route transitions, PWA registration
features/          Domain modules: pools, jobs, supplier, worker, admin, profile
lib/               Auth and roles, Supabase clients, notifications, impact, activity
public/            Brand assets, illustrations, service worker
scripts/           Demo provisioning, verification, and QA suites
supabase/          SQL migrations and local Supabase configuration
docs/              Setup notes, design references, README assets
proxy.ts           Supabase session refresh for matched routes
vercel.json        Cron schedule
```

## Getting started

### Prerequisites

- **Node.js 24** (the version used by CI) and npm.
- A **Supabase project** for the authenticated app, or the **Supabase CLI and Docker** for a local stack.
- Optional: a Chromium build for the browser QA suites. The QA README shows `npx playwright install chromium`; you can also point `QA_CHROME_PATH` at an existing binary.

### 1. Install

```bash
git clone https://github.com/stoy109/Pull.git
cd Pull
npm ci
```

### 2. Configure the app

```bash
cp .env.example .env.local
```

On PowerShell, use `Copy-Item .env.example .env.local`. Set at least:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

The public `/showcase` page renders without Supabase credentials. Authenticated routes need a configured Supabase project with the migrations applied.

### 3. Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### 4. Local database and demo data (optional)

This path requires Docker and the Supabase CLI. The first `supabase start` can take a while because it pulls the local stack images.

```bash
npx supabase start
npx supabase db reset --local
npx supabase status
```

Copy the local API URL and publishable/anon key from `supabase status` into `.env.local`. Then create `.env.admin.local` and never commit it:

```bash
SUPABASE_SECRET_KEY=<local-secret-key>
ADMIN_TEMP_PASSWORD=<demo-password-at-least-12-chars>
```

Provision the three role accounts and seed their demo data:

```bash
npm run provision:roles
npm run seed:roles
```

| Role | Demo email |
| --- | --- |
| UMKM | `demo.umkm@pull.example.com` |
| Pekerja | `demo.pekerja@pull.example.com` |
| Supplier | `demo.supplier@pull.example.com` |

Use the password you set as `ADMIN_TEMP_PASSWORD`. The provisioning scripts refuse non-local Supabase URLs unless `--allow-remote` is passed; do not run them against production, because they can reset demo passwords and overwrite demo profiles.

To open the admin workspace, set `ADMIN_EMAIL` and `ADMIN_TEMP_PASSWORD` in `.env.admin.local`, then run:

```bash
node scripts/provision-admin.mjs
```

If the script sends an invite instead of creating a password account, open the local Mailpit inbox shown by `supabase status` to finish the flow.

### 5. Run the checks

```bash
npm run lint
npx next typegen
npm run typecheck
npm test
npm run build
```

## Environment variables

| Variable | Scope | Required | Purpose |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Browser and server | Yes | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser and server | Yes | Publishable/anon key used by the SSR clients. |
| `NEXT_PUBLIC_SITE_URL` | Server | Recommended | Origin for auth email links; avoids trusting the incoming Host header. |
| `SUPABASE_ACCESS_TOKEN` | CLI | CLI only | Supabase CLI authentication. |
| `POSTAL_LOOKUP_API_URL` | Server | Optional | Upstream service for `/api/location/lookup-postal-code`; defaults to `http://127.0.0.1:8000`. |
| `NEXT_PUBLIC_PHONE_VERIFICATION_ENABLED` | Browser | Optional | Set to `true` only after an SMS provider is configured in Supabase. |
| `RESEND_API_KEY` | Server | Optional | Enables the email digest. |
| `EMAIL_FROM` | Server | Optional | Sender address for the digest. |
| `CRON_SECRET` | Server | Optional | Bearer secret required by `/api/notifications/digest`. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server | Optional | Cross-user reads for the digest. Never expose it to the browser or prefix it with `NEXT_PUBLIC_`. |
| `UMKM_EMAIL`, `WORKER_EMAIL`, `SUPPLIER_EMAIL` | Local scripts | Optional | Custom demo accounts for the verification scripts; copy them to `.env.roles.local`. |
| `UMKM_PASSWORD`, `WORKER_PASSWORD`, `SUPPLIER_PASSWORD` | Local scripts | Optional | Passwords for the custom demo accounts above. |

## Database, auth, and security

### Roles and access

- The four roles are `admin`, `umkm`, `pekerja`, and `supplier`.
- Onboarding offers `umkm`, `pekerja`, and `supplier`; admin is never self-selectable.
- `lib/auth/roles.ts` resolves the role from trusted app metadata and the `profiles` row. User metadata is only a fallback for onboarding.
- `lib/auth/access.ts` enforces the role at the route boundary and redirects each role to its own dashboard.

### Data access

- Row Level Security is enabled on every table in `public`.
- Multi-step operations run through security-definer RPCs. Each one pins `search_path`, has `EXECUTE` revoked from `public` and `anon`, re-checks the active role, and validates its input. The only RPCs `anon` can call are the public storefront ones: `get_public_umkm_profile`, `record_public_profile_view`, and `record_contact_redirect`.
- Server Actions and route handlers validate input and return safe error messages.
- Realtime subscriptions refresh the workspace when pools, applications, offers, orders, or notifications change.

### KYC documents

- The `kyc-documents` Storage bucket is private.
- Owners can upload and read their own documents; admins review them through short-lived signed URLs.
- Uploads are limited to PDF, JPEG, and PNG up to 850 KB. `lib/kyc/document-file.ts` checks each file's leading bytes against its declared type before it is stored.
- Owners can write to their folder with the Storage API directly, which skips that check, so the admin review checks the stored object again (`lib/kyc/stored-document.ts`). A file whose bytes do not match the type it is served as gets no signed link and cannot be approved.
- Owners can delete only uploads that no KYC submission references, so submitted evidence stays in place.
- The bucket and its policies are created by the migrations in `supabase/migrations/`.

### Notifications

- Database triggers create in-app notifications for applications, pool events, new jobs, and supplier demand.
- `components/realtime-refresh.tsx` subscribes to the relevant tables and refreshes the current route.
- `/api/notifications/digest` sends one digest per user per run when Resend is configured. `emailed_at` is stamped only after the provider accepts the message, so a failure leaves rows queued.
- The digest fails closed: no `CRON_SECRET` returns 503, a wrong secret returns 401, and no email provider leaves notifications queued.

### Security headers

`next.config.ts` sends `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options: DENY`, and `Cross-Origin-Opener-Policy: same-origin` on every response, so `next start` and self-hosted deployments get them too, and disables `X-Powered-By`. Vercel adds HSTS on its domains.

An enforced Content-Security-Policy is built by `lib/security/content-security-policy.ts` in two variants:

- **Nonce policy** for routes rendered per request (`/admin`, `/dashboard`, `/supplier`, `/worker`, `/umkm/[slug]`, `/verify-phone`, `/auth/redirect`, and the dynamic onboarding steps). `proxy.ts` generates a fresh nonce per request; Next.js stamps it on its scripts, and `'strict-dynamic'` lets them load the rest of the bundle. `'unsafe-inline'` scripts are not allowed there.
- **Static policy** for prerendered pages (sign-in, register, legal pages, `/showcase`), sent from `next.config.ts`. These pages are built once and cannot carry a nonce, so they keep `'unsafe-inline'` for scripts.

Both allow styles inline (React `style` attributes), images from HTTPS hosts (owner-supplied logos and product photos), fonts and scripts from the app origin only, and network requests only to the app, the configured Supabase project (REST, Auth, Storage, Realtime) and OpenStreetMap tiles. Framing, plugins, `<base>` and off-site form targets are blocked. If you add a route under a nonce prefix, check that the build lists it as dynamic (ƒ).

### Reporting a vulnerability

Follow [`SECURITY.md`](SECURITY.md): email [halo@pull.id](mailto:halo@pull.id) with `[SECURITY]` in the subject, or open a private GitHub advisory. Do not open a public issue for a suspected vulnerability.

## Testing and quality

### Local checks

| Command | Purpose |
| --- | --- |
| `npm run lint` | ESLint. |
| `npx next typegen` | Generate Next.js route types. |
| `npm run typecheck` | TypeScript with `tsc --noEmit`. |
| `npm test` | Node test runner unit tests. |
| `npm run build` | Production build. |

Run all five before opening a pull request; CI runs the same sequence on Node 24.

### Verification scripts

These scripts check role boundaries and dashboard data against a configured Supabase project:

```bash
npm run verify:roles
npm run verify:role-data
npm run verify:impact
```

`npm run verify:security` attacks the database boundaries directly with the public key: anonymous access, role escalation, cross-user reads and writes, admin RPCs, suspended accounts, the verified WhatsApp number, and KYC Storage. It creates and deletes its own users, so it runs only against a local stack:

```bash
SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... npm run verify:security
```

### QA suites

The `scripts/qa/` suites exercise real sessions, RLS, realtime, validation, and notification triggers against a linked Supabase project and a running dev server. They create data, so run the cleanup commands afterward.

```bash
npm run qa:users
npm run qa:full
npm run qa:api
npm run qa:realtime
npm run qa:validation
npm run qa:notif
npm run qa:notify:events
npm run qa:notify:jobs
npm run qa:notify:supplier
npm run qa:cleanup
npm run qa:cleanup:run
npm run qa:users:delete
```

See [`scripts/qa/README.md`](scripts/qa/README.md) for requirements, environment variables, and the expected baseline.

### Continuous integration

| Workflow | Trigger | What it runs |
| --- | --- | --- |
| **CI** | Pull requests and pushes to `master` | `npm ci`, lint, typegen, typecheck, test, and build on Node 24. |
| **CodeQL** | Pull requests, pushes to `master`, and a weekly schedule | JavaScript/TypeScript security analysis. |
| **Dependabot** | Weekly | npm updates (grouped by dependency type) and GitHub Actions updates. |

## Deployment

Pull is deployed on Vercel at [https://pull-phi.vercel.app/](https://pull-phi.vercel.app/).

1. Import the repository into Vercel and connect the `master` branch.
2. Add the environment variables from `.env.example` to the Vercel project. At minimum, set the Supabase URL, publishable key, and `NEXT_PUBLIC_SITE_URL` to the production origin.
3. Apply the SQL migrations to the hosted Supabase project before deploying code that depends on them:

   ```bash
   npx supabase link --project-ref <project-ref>
   npx supabase db push
   ```

4. Configure the daily digest if email is enabled:
   - `vercel.json` schedules `/api/notifications/digest` at `01:00 UTC` every day.
   - Set `CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, and `EMAIL_FROM`.
   - Vercel sends `Authorization: Bearer <CRON_SECRET>` to the endpoint.
5. Deploy. Preview deployments receive the same security headers from `next.config.ts`.

The regular application routes do not need a service-role key; only the digest route uses one, server-side.

## Status and limitations

Pull is under active development on `master`. The following gaps apply to the current deployment:

| Area | Current state |
| --- | --- |
| Payments | The schema stores `payment_transactions` and UMKM payment-method preferences, but no payment-provider checkout or webhook is configured. |
| Email digest | Dormant unless `RESEND_API_KEY` and `EMAIL_FROM` are set. In-app notifications are unaffected. |
| Web Push | Not implemented. Notifications are in-app, realtime, and optionally emailed. |
| Phone verification | Hidden unless `NEXT_PUBLIC_PHONE_VERIFICATION_ENABLED=true` and an SMS provider is configured in Supabase. |
| Content-Security-Policy | Enforced. Nonce-based on per-request routes, `'unsafe-inline'` scripts only on prerendered pages. Validated in Chrome across sign-up, onboarding, every role dashboard, maps (with and without the service worker), Realtime, KYC review and sign-out. |

## Contributors

| Contributor | GitHub |
| --- | --- |
| Matthew Pangemanan | [@DaxnGo](https://github.com/DaxnGo) |
| stoy109 | [@stoy109](https://github.com/stoy109) |
| sannmii | [@sannmii](https://github.com/sannmii) |

Contributions are welcome. [`CONTRIBUTING.md`](CONTRIBUTING.md) covers the branch and commit conventions, the required checks, and the rules for database migrations.

## Documentation

- [`docs/setup/rbac-demo-accounts.md`](docs/setup/rbac-demo-accounts.md) — demo accounts and role setup notes.
- [`docs/design-reference/`](docs/design-reference/) — product and design references.
- [`scripts/qa/README.md`](scripts/qa/README.md) — QA suite requirements and commands.
- [`SECURITY.md`](SECURITY.md) — vulnerability reporting and hardening notes.
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — workflow, required checks, and migration rules.
- [`CHANGELOG.md`](CHANGELOG.md) — notable changes by date.
- [`.env.example`](.env.example) — environment variable reference.

## License

No license is specified for this repository. Add a `LICENSE` file before redistributing or reusing the code.
