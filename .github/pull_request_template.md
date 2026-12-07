## What and why

<!-- What does this change, and which problem does it solve? Link the issue. -->

## How it was tested

- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`
- [ ] `npm run e2e` / `npm run test:db` (needed for page, Server Action or SQL changes)
- [ ] Checked in the browser on mobile width

## Database

- [ ] No migration
- [ ] New migration named `YYYYMMDDNNNN_description.sql`, RLS on new tables, `search_path` and grants on new functions, test added in `supabase/tests/db/`

## Notes for deployment

<!-- New environment variables, migration steps, or anything to do on Vercel or Supabase. -->
