# 0004. The worker area uses App Router pages, not React Router

- Status: Accepted
- Date: 2026-12-07

## Context

`/worker` was a client-side React Router app mounted in one App Router page. It duplicated routing, shipped `react-router-dom` to every worker, fetched data from the browser, and bypassed the per-route server rendering and CSP handling the rest of the app uses.

## Decision

`app/(protected)/worker/[[...slug]]/page.tsx` resolves the worker sections on the server, loads their data there, and renders them inside a shared client shell (`features/worker-dashboard/components/app-shell.tsx`) that uses `next/link`. Unknown paths redirect to `/worker/dashboard`. `react-router-dom` is removed.

## Consequences

- Worker pages follow the same patterns as the UMKM and supplier areas: Server Components for data, Server Actions for writes.
- Navigation between worker sections is a normal App Router transition.
