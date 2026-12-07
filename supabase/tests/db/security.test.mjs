import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { as, closeAll, connect, createJob, createUser } from "./helpers.mjs";

let admin;
before(async () => { admin = await connect(); });
after(closeAll);

test("every public table enables row level security", async () => {
  const { rows } = await admin.query(
    "select tablename from pg_catalog.pg_tables where schemaname = 'public' and not rowsecurity order by 1",
  );
  assert.deepEqual(rows.map((row) => row.tablename), []);
});

test("every SECURITY DEFINER function in public pins search_path", async () => {
  const { rows } = await admin.query(`
    select p.proname
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) setting where setting like 'search_path=%')
    order by 1`);
  assert.deepEqual(rows.map((row) => row.proname), []);
});

test("anonymous callers can execute only the public storefront and rate-limit functions", async () => {
  const { rows } = await admin.query(`
    select distinct p.proname
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prorettype <> 'pg_catalog.trigger'::pg_catalog.regtype
      and has_function_privilege('anon', p.oid, 'execute')
    order by 1`);
  assert.deepEqual(rows.map((row) => row.proname), [
    "consume_rate_limit",
    "get_public_umkm_profile",
    "record_contact_redirect",
    "record_public_profile_view",
  ]);
});

test("legacy and client-authored audit RPCs no longer exist", async () => {
  const { rows } = await admin.query(`
    select to_regprocedure('public.create_job_posting(text,text)') as job,
           to_regprocedure('public.create_supplier_offer(text,text,numeric)') as offer,
           to_regprocedure('public.record_current_activity(text,text,text,text,jsonb)') as activity`);
  assert.deepEqual(rows[0], { job: null, offer: null, activity: null });
});

test("signed-in users cannot write the activity log directly", async () => {
  const worker = await createUser(admin, "pekerja");
  const client = await connect();
  await assert.rejects(
    as(client, worker.id,
      `insert into public.activity_logs (actor_id, actor_role, event_type, category, description, status)
       values ($1, 'pekerja', 'application.submitted', 'recruitment', 'forged', 'success')`, [worker.id]),
    /permission denied/,
  );
});

test("a suspended account loses direct reads through RLS", async () => {
  const owner = await createUser(admin, "umkm");
  const worker = await createUser(admin, "pekerja");
  const jobId = await createJob(admin, owner.id);
  const client = await connect();
  const visible = async () => (await as(client, worker.id, "select id from public.job_postings where id = $1", [jobId])).rowCount;

  assert.equal(await visible(), 1);
  await admin.query("update public.profiles set account_status = 'suspended' where id = $1", [worker.id]);
  assert.equal(await visible(), 0);
  // Their own profile stays readable so the app can show the suspension page.
  const own = await as(client, worker.id, "select account_status from public.profiles where id = $1", [worker.id]);
  assert.equal(own.rows[0].account_status, "suspended");
});

test("a worker cannot call UMKM-only RPCs", async () => {
  const worker = await createUser(admin, "pekerja");
  const client = await connect();
  await assert.rejects(as(client, worker.id, "select public.join_pool(gen_random_uuid(), 1)"), /UMKM account required/);
});

test("onboarding records the role choice server-side", async () => {
  const user = await createUser(admin, null);
  const client = await connect();
  await as(client, user.id, "select public.set_own_role('pekerja')");
  const { rows } = await admin.query(
    "select actor_role::text, event_type from public.activity_logs where actor_id = $1", [user.id]);
  assert.deepEqual(rows, [{ actor_role: "pekerja", event_type: "role.changed" }]);
});

test("every audit event type written by a function is allowed by the log constraint", async () => {
  const { rows: [constraint] } = await admin.query(
    "select pg_get_constraintdef(oid) as definition from pg_catalog.pg_constraint where conname = 'activity_logs_event_type_check'");
  const allowed = new Set(constraint.definition.match(/'[a-z_]+\.[a-z_]+'/g).map((value) => value.slice(1, -1)));
  const { rows } = await admin.query(`
    select p.proname, p.prosrc
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosrc like '%activity_logs%'`);
  const missing = [];
  for (const { proname, prosrc } of rows) {
    for (const [, event] of prosrc.matchAll(/'((?:auth|profile|account|role|access|job|application|assignment|work|rating|pool|supplier)\.[a-z_]+)'/g)) {
      if (!allowed.has(event)) missing.push(`${proname}: ${event}`);
    }
  }
  assert.deepEqual(missing, []);
});
