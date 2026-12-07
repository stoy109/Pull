-- Integrity and privacy hardening from the December 2026 project audit
-- (PULL_PROJECT_AUDIT.md: SEC-02, SEC-03, SEC-05, SEC-09, SEC-11, TD-14,
-- TD-16, P2-7).
--
--  1. Legacy RPCs from 202607230006 are removed. create_job_posting let a UMKM
--     publish a job without category, wage, dates or quota, and
--     create_supplier_offer was already unreachable (EXECUTE revoked).
--  2. The admin activity log is written only by the business RPCs.
--     record_current_activity let any signed-in user insert events with a
--     free-text description, which the admin monitor showed as real activity.
--     set_own_role now records the onboarding role choice itself.
--  3. Storefront views and contact clicks count each viewer once per event and
--     day, never count the owner, and stop at a daily cap per profile, so a
--     script can no longer inflate the metrics without limit.
--  4. A worker who withdrew an application can apply to the same job again;
--     only one non-withdrawn application per worker and job is allowed.
--  5. Suspended accounts lose read access through RLS too, not only through
--     the RPCs, so a still-valid session cannot keep reading data.
--  6. The e-mail digest claims rows before sending, so overlapping cron runs
--     cannot mail the same notification twice.
--  7. Indexes for the notification inbox and foreign keys without one.
--  8. Retention: old logs and read notifications are purged daily, and KYC
--     documents are deleted after a decision (see the retention endpoint).
--  9. Self-service account deletion.

begin;

-- 1. Legacy RPCs -----------------------------------------------------------

drop function if exists public.create_job_posting(text, text);
drop function if exists public.create_supplier_offer(text, text, numeric);

-- 2. Server-authored audit trail -----------------------------------------

drop function if exists public.record_current_activity(text, text, text, text, jsonb);

create or replace function public.set_own_role(requested_role text)
returns public.app_role
language plpgsql
security definer
set search_path = ''
as $$
declare
  parsed_role public.app_role;
  stored_role public.app_role;
  stored_status public.account_status;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if requested_role not in ('umkm', 'pekerja', 'supplier') then
    raise exception 'Role is not available for public onboarding';
  end if;

  parsed_role := requested_role::public.app_role;

  select role, account_status
    into stored_role, stored_status
  from public.profiles
  where id = auth.uid()
  for update;

  if not found then
    raise exception 'Profile is not available';
  end if;

  if stored_status <> 'active'::public.account_status then
    raise exception 'Account is not active';
  end if;

  if stored_role is not null and stored_role <> parsed_role then
    raise exception 'Role can only be selected once';
  end if;

  update public.profiles
  set role = parsed_role,
      updated_at = now()
  where id = auth.uid();

  -- The auth trigger may already have copied the onboarding role into the
  -- profile, so log whenever onboarding completes for the first time.
  if not exists (
    select 1
    from public.activity_logs as logs
    where logs.actor_id = auth.uid()
      and logs.event_type = 'role.changed'
  ) then
    insert into public.activity_logs (
      actor_id, actor_role, event_type, category, target_type, target_id, description, status
    )
    values (
      auth.uid(),
      parsed_role,
      'role.changed',
      'account'::public.activity_category,
      'user',
      auth.uid()::text,
      'Peran akun diatur sebagai ' || parsed_role::text,
      'success'::public.activity_status
    );
  end if;

  return parsed_role;
end;
$$;

-- 2b. Event types written by leave_pool and delete_pool ---------------------
-- Both RPCs log an event the original check constraint never allowed, so
-- every call failed with 23514 and members could not leave or delete a pool.

alter table public.activity_logs drop constraint if exists activity_logs_event_type_check;
alter table public.activity_logs add constraint activity_logs_event_type_check check (
  event_type = any (array[
      'access.denied',
      'account.reactivated',
      'account.suspended',
      'application.accepted',
      'application.rejected',
      'application.submitted',
      'application.withdrawn',
      'assignment.completed',
      'auth.login_succeeded',
      'auth.logout',
      'job.created',
      'job.published',
      'job.updated',
      'pool.created',
      'pool.deleted',
      'pool.joined',
      'pool.left',
      'pool.status_changed',
      'profile.updated',
      'rating.submitted',
      'role.changed',
      'supplier.offer_created',
      'supplier.order_status_changed',
      'work.confirmed'
  ])
);

-- 3. Deduplicated storefront metrics -------------------------------------

create table if not exists public.profile_engagement_events (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  event text not null check (event in ('view', 'whatsapp', 'website')),
  viewer_key text not null check (char_length(viewer_key) between 16 and 128),
  event_date date not null default current_date,
  created_at timestamptz not null default now(),
  primary key (profile_id, event, event_date, viewer_key)
);

create index if not exists profile_engagement_events_date_idx
  on public.profile_engagement_events(event_date);

alter table public.profile_engagement_events enable row level security;
revoke all on table public.profile_engagement_events from public, anon, authenticated;

-- Returns true when this viewer has not been counted for the event today.
-- Signed-in viewers are keyed by their user id; anonymous viewers by the key
-- the app derives from a keyed hash of the client address. A direct caller can
-- invent keys, so each profile counts at most 300 viewers per event and day.
create or replace function public.count_profile_engagement(
  target_profile_id uuid,
  engagement_event text,
  raw_viewer_key text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  resolved_key text := coalesce(auth.uid()::text, nullif(trim(raw_viewer_key), ''));
  counted_today integer;
begin
  if target_profile_id is null or target_profile_id = auth.uid() then
    return false;
  end if;
  if resolved_key is null or char_length(resolved_key) not between 16 and 128 then
    return false;
  end if;

  select count(*)
    into counted_today
  from public.profile_engagement_events as events
  where events.profile_id = target_profile_id
    and events.event = engagement_event
    and events.event_date = current_date;

  if counted_today >= 300 then
    return false;
  end if;

  insert into public.profile_engagement_events(profile_id, event, viewer_key)
  values (target_profile_id, engagement_event, resolved_key)
  on conflict do nothing;

  return found;
end;
$$;

revoke all on function public.count_profile_engagement(uuid, text, text)
  from public, anon, authenticated, service_role;

drop function if exists public.record_public_profile_view(text);

create function public.record_public_profile_view(
  profile_slug text,
  viewer_key text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_profile_id uuid;
begin
  select profiles.id
    into target_profile_id
  from public.profiles as profiles
  where profiles.public_slug = lower(trim(profile_slug))
    and profiles.role = 'umkm'::public.app_role
    and profiles.account_status = 'active'::public.account_status
    and profiles.storefront_enabled;

  if target_profile_id is null
    or not public.count_profile_engagement(target_profile_id, 'view', viewer_key) then
    return false;
  end if;

  update public.profiles
  set profile_views = profile_views + 1
  where id = target_profile_id;

  return true;
end;
$$;

drop function if exists public.record_contact_redirect(text, text);

create function public.record_contact_redirect(
  profile_slug text,
  contact_channel text default 'whatsapp',
  viewer_key text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_profile_id uuid;
  raw_target text;
  digits text;
  redirect_target text;
begin
  if contact_channel not in ('whatsapp', 'website') then
    raise exception 'Contact channel is invalid';
  end if;

  select profiles.id,
         case contact_channel
           when 'whatsapp' then case
             when profiles.whatsapp_verified_at is not null
               or (
                 public.current_active_role() = 'pekerja'::public.app_role
                 and exists (
                   select 1
                   from public.job_applications as applications
                   join public.job_postings as jobs on jobs.id = applications.job_id
                   where applications.worker_id = auth.uid()
                     and applications.status <> 'withdrawn'
                     and jobs.owner_id = profiles.id
                 )
               )
               then profiles.phone
             else null
           end
           else profiles.website_url
         end
    into target_profile_id, raw_target
  from public.profiles as profiles
  where profiles.public_slug = lower(trim(profile_slug))
    and profiles.role = 'umkm'::public.app_role
    and profiles.account_status = 'active'::public.account_status
    and (
      profiles.storefront_enabled
      or (
        contact_channel = 'whatsapp'
        and public.current_active_role() = 'pekerja'::public.app_role
        and exists (
          select 1
          from public.job_applications as applications
          join public.job_postings as jobs on jobs.id = applications.job_id
          where applications.worker_id = auth.uid()
            and applications.status <> 'withdrawn'
            and jobs.owner_id = profiles.id
        )
      )
    );

  if target_profile_id is null or raw_target is null then
    raise exception 'Contact target is not available';
  end if;

  if contact_channel = 'whatsapp' then
    digits := regexp_replace(raw_target, '[^0-9]', '', 'g');
    if left(digits, 1) = '0' then
      digits := '62' || substr(digits, 2);
    end if;
    if char_length(digits) not between 8 and 15 then
      raise exception 'Contact target is not available';
    end if;
    redirect_target := 'https://wa.me/' || digits;
  else
    if raw_target !~ '^https://' then
      raise exception 'Contact target is not available';
    end if;
    redirect_target := raw_target;
  end if;

  -- Count each viewer once per channel and day; owners are never counted.
  if public.count_profile_engagement(target_profile_id, contact_channel, viewer_key) then
    insert into public.contact_redirect_logs(profile_id, viewer_id, channel)
    values (target_profile_id, auth.uid(), contact_channel);
    update public.profiles
    set contact_count = contact_count + 1
    where id = target_profile_id;
  end if;

  return redirect_target;
end;
$$;

revoke all on function public.record_public_profile_view(text, text) from public, anon, authenticated, service_role;
revoke all on function public.record_contact_redirect(text, text, text) from public, anon, authenticated, service_role;
grant execute on function public.record_public_profile_view(text, text) to anon, authenticated;
grant execute on function public.record_contact_redirect(text, text, text) to anon, authenticated;

-- 4. Re-application after withdrawal --------------------------------------

do $$
declare
  constraint_name text;
begin
  select conname
    into constraint_name
  from pg_catalog.pg_constraint
  where conrelid = 'public.job_applications'::regclass
    and contype = 'u'
    and pg_catalog.pg_get_constraintdef(oid) = 'UNIQUE (job_id, worker_id)';

  if constraint_name is not null then
    execute format('alter table public.job_applications drop constraint %I', constraint_name);
  end if;
end
$$;

create unique index if not exists job_applications_one_open_per_worker_idx
  on public.job_applications(job_id, worker_id)
  where status <> 'withdrawn';

-- 5. Suspension also applies to direct reads -------------------------------

create or replace function public.current_account_is_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select profiles.account_status = 'active'::public.account_status
      from public.profiles as profiles
      where profiles.id = auth.uid()
    ),
    true
  );
$$;

revoke all on function public.current_account_is_active() from public, anon;
grant execute on function public.current_account_is_active() to authenticated;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'activity_logs', 'job_postings', 'job_applications', 'supplier_offers',
    'impact_action_logs', 'business_products', 'pools', 'pool_members',
    'supplier_orders', 'ratings', 'points_ledger', 'notification_preferences',
    'notifications', 'contact_redirect_logs', 'kyc_submissions',
    'payment_transactions', 'worker_certificates', 'worker_portfolio',
    'worker_preferences'
  ]
  loop
    if to_regclass('public.' || table_name) is not null then
      execute format('drop policy if exists %I on public.%I', table_name || '_active_account_only', table_name);
      -- Restrictive: combined with AND on top of the existing ownership policies.
      execute format(
        'create policy %I on public.%I as restrictive for all to authenticated '
        'using ((select public.current_account_is_active())) '
        'with check ((select public.current_account_is_active()))',
        table_name || '_active_account_only',
        table_name
      );
    end if;
  end loop;
end
$$;

-- 6. Digest claims ---------------------------------------------------------

alter table public.notifications
  add column if not exists email_claimed_at timestamptz;

drop function if exists public.list_pending_notifications(int);

-- Claims up to batch_size unsent notifications for 15 minutes. A concurrent
-- run skips claimed rows; a crashed run's claims expire and are retried.
create or replace function public.claim_pending_notifications(batch_size int default 200)
returns table (
  id uuid,
  user_id uuid,
  email text,
  display_name text,
  notification_type text,
  title text,
  body text,
  created_at timestamptz
)
language sql
security definer
set search_path = ''
as $$
  with candidates as (
    select notifications.id
    from public.notifications as notifications
    join public.profiles as profiles
      on profiles.id = notifications.user_id
    left join public.notification_preferences as preferences
      on preferences.user_id = notifications.user_id
    where notifications.emailed_at is null
      and (
        notifications.email_claimed_at is null
        or notifications.email_claimed_at < now() - interval '15 minutes'
      )
      and profiles.email is not null
      and profiles.account_status = 'active'::public.account_status
      and coalesce(preferences.email_enabled, true)
    order by notifications.created_at
    limit greatest(1, least(coalesce(batch_size, 200), 500))
    for update of notifications skip locked
  ),
  claimed as (
    update public.notifications as notifications
       set email_claimed_at = now()
      from candidates
     where notifications.id = candidates.id
    returning notifications.id, notifications.user_id, notifications.notification_type,
              notifications.title, notifications.body, notifications.created_at
  )
  select claimed.id, claimed.user_id, profiles.email, profiles.display_name,
         claimed.notification_type, claimed.title, claimed.body, claimed.created_at
  from claimed
  join public.profiles as profiles on profiles.id = claimed.user_id
  order by claimed.created_at;
$$;

-- Releases claims after a failed send so the next run retries them.
create or replace function public.release_notification_claims(target_ids uuid[])
returns int
language sql
security definer
set search_path = ''
as $$
  with released as (
    update public.notifications
       set email_claimed_at = null
     where id = any(target_ids)
       and emailed_at is null
    returning 1
  )
  select count(*)::int from released;
$$;

revoke all on function public.claim_pending_notifications(int) from public, anon, authenticated;
revoke all on function public.release_notification_claims(uuid[]) from public, anon, authenticated;
grant execute on function public.claim_pending_notifications(int) to service_role;
grant execute on function public.release_notification_claims(uuid[]) to service_role;

-- 7. Indexes -----------------------------------------------------------------

-- get_my_notifications lists read and unread rows by recency.
create index if not exists notifications_user_created_idx
  on public.notifications(user_id, created_at desc);
create index if not exists supplier_orders_offer_idx
  on public.supplier_orders(offer_id);
create index if not exists points_ledger_job_application_idx
  on public.points_ledger(job_application_id) where job_application_id is not null;
create index if not exists points_ledger_supplier_order_idx
  on public.points_ledger(supplier_order_id) where supplier_order_id is not null;
create index if not exists kyc_submissions_reviewed_by_idx
  on public.kyc_submissions(reviewed_by) where reviewed_by is not null;
-- Used by the storage delete policy's NOT EXISTS check.
create index if not exists kyc_submissions_storage_path_idx
  on public.kyc_submissions(storage_path);
create index if not exists contact_redirect_logs_viewer_idx
  on public.contact_redirect_logs(viewer_id) where viewer_id is not null;

-- 8. Retention -----------------------------------------------------------------

alter table public.kyc_submissions
  add column if not exists document_deleted_at timestamptz;

create or replace function public.purge_expired_records()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  purged_activity integer;
  purged_notifications integer;
  purged_contacts integer;
  purged_engagement integer;
begin
  delete from public.activity_logs where created_at < now() - interval '400 days';
  get diagnostics purged_activity = row_count;

  delete from public.notifications
  where read_at is not null and created_at < now() - interval '180 days';
  get diagnostics purged_notifications = row_count;

  delete from public.contact_redirect_logs where created_at < now() - interval '400 days';
  get diagnostics purged_contacts = row_count;

  delete from public.profile_engagement_events where event_date < current_date - 30;
  get diagnostics purged_engagement = row_count;

  if to_regclass('public.request_rate_limits') is not null then
    delete from public.request_rate_limits where window_start < now() - interval '1 day';
  end if;

  return jsonb_build_object(
    'activity_logs', purged_activity,
    'notifications', purged_notifications,
    'contact_redirect_logs', purged_contacts,
    'profile_engagement_events', purged_engagement
  );
end;
$$;

-- KYC images of decided submissions older than retention_days, for the
-- retention endpoint to delete from Storage before marking them.
create or replace function public.list_expired_kyc_documents(
  retention_days int default 90,
  batch_size int default 100
)
returns table (id uuid, storage_path text)
language sql
stable
security definer
set search_path = ''
as $$
  select submissions.id, submissions.storage_path
  from public.kyc_submissions as submissions
  where submissions.status in ('approved', 'rejected')
    and submissions.document_deleted_at is null
    and submissions.reviewed_at < now() - make_interval(days => greatest(30, coalesce(retention_days, 90)))
  order by submissions.reviewed_at
  limit greatest(1, least(coalesce(batch_size, 100), 500));
$$;

create or replace function public.mark_kyc_documents_deleted(target_ids uuid[])
returns int
language sql
security definer
set search_path = ''
as $$
  with marked as (
    update public.kyc_submissions
       set document_deleted_at = now(),
           updated_at = now()
     where id = any(target_ids)
       and document_deleted_at is null
    returning 1
  )
  select count(*)::int from marked;
$$;

revoke all on function public.purge_expired_records() from public, anon, authenticated;
revoke all on function public.list_expired_kyc_documents(int, int) from public, anon, authenticated;
revoke all on function public.mark_kyc_documents_deleted(uuid[]) from public, anon, authenticated;
grant execute on function public.purge_expired_records() to service_role;
grant execute on function public.list_expired_kyc_documents(int, int) to service_role;
grant execute on function public.mark_kyc_documents_deleted(uuid[]) to service_role;

do $$
begin
  begin
    create extension if not exists pg_cron;
  exception
    when insufficient_privilege or feature_not_supported then
      raise notice 'pg_cron tidak dapat diaktifkan; pembersihan data harian dilewati';
      return;
  end;

  if not exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron tidak tersedia; pembersihan data harian dilewati';
    return;
  end if;

  if exists (select 1 from cron.job where jobname = 'purge-expired-records-daily') then
    perform cron.unschedule('purge-expired-records-daily');
  end if;

  perform cron.schedule(
    'purge-expired-records-daily',
    '30 2 * * *',
    'select public.purge_expired_records();'
  );
end
$$;

-- 9. Account deletion --------------------------------------------------------

alter table public.profiles
  add column if not exists deleted_at timestamptz;

-- The auth trigger must not copy metadata back into a deleted profile.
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
    updated_at = now()
  where public.profiles.deleted_at is null;

  return new;
end;
$$;

revoke all on function public.sync_auth_user_profile() from public, anon, authenticated;

-- Why the caller's account cannot be deleted yet, or null when it can.
create or replace function public.get_account_deletion_blocker()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
begin
  if actor_id is null then
    raise exception 'Authentication required';
  end if;
  if public.is_active_admin() then
    return 'admin';
  end if;
  if exists (
    select 1 from public.supplier_orders as orders
    where (orders.buyer_id = actor_id or orders.supplier_id = actor_id)
      and orders.status in ('pending', 'accepted', 'processing', 'shipped')
  ) then
    return 'open-orders';
  end if;
  if exists (
    select 1
    from public.job_applications as applications
    join public.job_postings as jobs on jobs.id = applications.job_id
    where applications.status = 'accepted'
      and applications.completed_at is null
      and (applications.worker_id = actor_id or jobs.owner_id = actor_id)
  ) then
    return 'open-jobs';
  end if;
  if exists (
    select 1
    from public.pools as pools
    where pools.status in ('open', 'threshold_met', 'ready', 'ordered')
      and (
        pools.owner_id = actor_id
        or exists (
          select 1 from public.pool_members as members
          where members.pool_id = pools.id and members.member_id = actor_id
        )
      )
  ) then
    return 'open-pools';
  end if;
  return null;
end;
$$;

-- Removes the caller's KYC submissions and returns the Storage paths, which
-- the owner may then delete (the delete policy only covers unreferenced
-- objects). Without its evidence the account loses KYC verification, so this
-- cannot be used to keep a verified level while hiding the documents.
create or replace function public.withdraw_my_kyc_documents()
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  paths text[];
begin
  if actor_id is null then
    raise exception 'Authentication required';
  end if;

  with removed as (
    delete from public.kyc_submissions
    where user_id = actor_id
    returning storage_path, document_deleted_at
  )
  select coalesce(array_agg(removed.storage_path) filter (where removed.document_deleted_at is null), '{}')
    into paths
  from removed;

  update public.profiles
     set kyc_status = 'not_submitted',
         verification_level = case when whatsapp_verified_at is not null then 1 else 0 end,
         updated_at = now()
   where id = actor_id;

  return paths;
end;
$$;

-- Deletes the caller's account after withdraw_my_kyc_documents.
-- Accounts without order or payment history are deleted from auth.users, which
-- cascades to every row they own. Records a counterparty still relies on
-- (supplier orders, payments) block that cascade, so those accounts are
-- anonymised and suspended instead; the server action then bans the auth user
-- when the service role is configured, and signs the session out.
create or replace function public.delete_current_account()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  blocker text := public.get_account_deletion_blocker();
begin
  if blocker is not null then
    raise exception 'Account cannot be deleted yet' using errcode = 'P0001', hint = blocker;
  end if;

  delete from public.kyc_submissions where user_id = actor_id;

  begin
    delete from auth.users where id = actor_id;
    return 'deleted';
  exception
    when foreign_key_violation or insufficient_privilege then
      null;
  end;

  update public.profiles
     set email = null,
         display_name = 'Akun dihapus',
         business_name = null,
         headline = null,
         delivery_area = null,
         phone = null,
         public_slug = null,
         business_description = null,
         business_category = null,
         business_address = null,
         district = null,
         latitude = null,
         longitude = null,
         logo_url = null,
         cover_url = null,
         website_url = null,
         storefront_enabled = false,
         whatsapp_verified_at = null,
         kyc_status = 'not_submitted',
         verification_level = 0,
         account_status = 'suspended'::public.account_status,
         deleted_at = now(),
         updated_at = now()
   where id = actor_id;

  begin
    update auth.users
       set raw_user_meta_data = jsonb_build_object('account_deleted', true)
     where id = actor_id;
  exception
    when insufficient_privilege then
      null;
  end;

  delete from public.worker_preferences where user_id = actor_id;
  delete from public.worker_portfolio where worker_id = actor_id;
  delete from public.notifications where user_id = actor_id;
  delete from public.business_products where owner_id = actor_id;
  update public.job_postings set status = 'closed', updated_at = now()
   where owner_id = actor_id and status <> 'closed';
  update public.supplier_offers set status = 'inactive', updated_at = now()
   where supplier_id = actor_id and status <> 'inactive';

  return 'anonymised';
end;
$$;

revoke all on function public.get_account_deletion_blocker() from public, anon, authenticated;
revoke all on function public.withdraw_my_kyc_documents() from public, anon, authenticated;
revoke all on function public.delete_current_account() from public, anon, authenticated;
grant execute on function public.get_account_deletion_blocker() to authenticated;
grant execute on function public.withdraw_my_kyc_documents() to authenticated;
grant execute on function public.delete_current_account() to authenticated;

-- 10. Auth rate limiting -----------------------------------------------------
--
-- Supabase Auth limits by client IP, but the sign-in, sign-up and reset Server
-- Actions call it from the server, where every visitor shares one address.
-- The app keeps its own fixed-window counter per (action, visitor) here. Keys
-- are HMACs computed by the server, so the table holds no IP addresses and a
-- direct caller cannot exhaust another visitor's bucket.

create table if not exists public.request_rate_limits (
  bucket_key text not null check (char_length(bucket_key) between 16 and 128),
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (bucket_key, window_start)
);

alter table public.request_rate_limits enable row level security;
revoke all on table public.request_rate_limits from public, anon, authenticated;

create or replace function public.consume_rate_limit(
  bucket_key text,
  max_hits int,
  window_seconds int
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  bounded_window int := greatest(10, least(coalesce(window_seconds, 60), 86400));
  current_window timestamptz;
  recorded_hits int;
begin
  if consume_rate_limit.bucket_key is null
    or char_length(consume_rate_limit.bucket_key) not between 16 and 128 then
    return false;
  end if;

  current_window := to_timestamp(floor(extract(epoch from now()) / bounded_window) * bounded_window);

  insert into public.request_rate_limits as limits (bucket_key, window_start, hits)
  values (consume_rate_limit.bucket_key, current_window, 1)
  on conflict on constraint request_rate_limits_pkey
  do update set hits = limits.hits + 1
  returning limits.hits into recorded_hits;

  return recorded_hits <= greatest(1, least(coalesce(max_hits, 10), 1000));
end;
$$;

revoke all on function public.consume_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, int, int) to anon, authenticated;


commit;
