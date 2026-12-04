-- Worker preferences could not be saved.
--
-- The insert/update policies called public.current_active_role(), but EXECUTE
-- on that function is revoked from `authenticated` (it is only meant to run
-- inside SECURITY DEFINER RPCs). Policy expressions run with the caller's
-- privileges, so every upsert from /worker/settings failed with
-- "permission denied for function current_active_role".
--
-- The same rule — the caller is an active worker writing their own row — is
-- now checked against the caller's own profile row, which `authenticated` can
-- read under profiles_select_self_or_admin. No function privileges change.

begin;

drop policy if exists "worker_preferences_insert_own" on public.worker_preferences;
create policy "worker_preferences_insert_own"
  on public.worker_preferences
  for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1
      from public.profiles as profiles
      where profiles.id = auth.uid()
        and profiles.role = 'pekerja'::public.app_role
        and profiles.account_status = 'active'::public.account_status
    )
  );

drop policy if exists "worker_preferences_update_own" on public.worker_preferences;
create policy "worker_preferences_update_own"
  on public.worker_preferences
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1
      from public.profiles as profiles
      where profiles.id = auth.uid()
        and profiles.role = 'pekerja'::public.app_role
        and profiles.account_status = 'active'::public.account_status
    )
  );

commit;
