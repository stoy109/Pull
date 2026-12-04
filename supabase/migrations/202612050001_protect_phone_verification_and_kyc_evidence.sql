-- Security hardening found during the December 2026 audit.
--
-- 1. A verified WhatsApp number could be swapped for an unverified one.
--    `auth.updateUser({ data: { phone } })` is callable by every signed-in
--    user, and the auth.users trigger copied the new phone into
--    public.profiles while leaving `whatsapp_verified_at` untouched. The
--    public profile then offered the new, unverified number as a verified
--    contact. `upsert_business_profile` already clears the timestamp when the
--    phone changes; the trigger now does the same.
--
-- 2. A user could delete KYC documents that were already submitted for review
--    or approved, removing the evidence behind their verification level. The
--    delete policy now only covers objects that no KYC submission references
--    (the cleanup the server actions run when submission fails).

begin;

create or replace function public.sync_auth_user_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (
    id,
    email,
    display_name,
    business_name,
    headline,
    delivery_area,
    phone,
    role,
    last_active_at
  )
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'full_name'),
    new.raw_user_meta_data ->> 'business_name',
    new.raw_user_meta_data ->> 'headline',
    new.raw_user_meta_data ->> 'delivery_area',
    new.raw_user_meta_data ->> 'phone',
    public.role_from_auth_metadata(new.raw_app_meta_data, new.raw_user_meta_data),
    now()
  )
  on conflict (id) do update set
    email = excluded.email,
    display_name = coalesce(excluded.display_name, public.profiles.display_name),
    business_name = coalesce(excluded.business_name, public.profiles.business_name),
    headline = coalesce(excluded.headline, public.profiles.headline),
    delivery_area = coalesce(excluded.delivery_area, public.profiles.delivery_area),
    phone = coalesce(excluded.phone, public.profiles.phone),
    -- A different number (ignoring formatting) is no longer the verified one.
    whatsapp_verified_at = case
      when excluded.phone is not null
        and regexp_replace(excluded.phone, '[^0-9]', '', 'g')
          is distinct from regexp_replace(coalesce(public.profiles.phone, ''), '[^0-9]', '', 'g')
        then null
      else public.profiles.whatsapp_verified_at
    end,
    role = coalesce(public.profiles.role, excluded.role),
    updated_at = now();

  return new;
end;
$$;

revoke all on function public.sync_auth_user_profile() from public, anon, authenticated;

drop policy if exists "kyc_documents_delete_own" on storage.objects;
create policy "kyc_documents_delete_own"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'kyc-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
    and not exists (
      select 1
      from public.kyc_submissions as submissions
      where submissions.storage_path = objects.name
    )
  );

commit;
