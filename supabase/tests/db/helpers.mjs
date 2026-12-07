// Helpers for the database integration tests (npm run test:db).
//
// They connect straight to the local Supabase Postgres started by
// `npm run e2e:start` and act as a user the same way PostgREST does: inside a
// transaction, set the JWT claims and switch to the `authenticated` (or
// `anon`) role, so auth.uid(), RLS and EXECUTE grants all apply.
// Never point TEST_DATABASE_URL at a hosted project: the tests create users.
import { randomUUID } from "node:crypto";
import pg from "pg";

export const DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:55422/postgres";

const host = new URL(DATABASE_URL).hostname;
if (!["127.0.0.1", "localhost", "::1", "db"].includes(host)) {
  throw new Error(`Refusing to run database tests against ${host}; use the local stack.`);
}

const clients = new Set();

export async function connect() {
  const client = new pg.Client({ connectionString: DATABASE_URL });
  await client.connect();
  clients.add(client);
  return client;
}

export async function closeAll() {
  await Promise.all([...clients].map((client) => client.end().catch(() => {})));
  clients.clear();
}

/** Creates a confirmed auth user whose profile has the given role. */
export async function createUser(admin, role, { status = "active", profile = {} } = {}) {
  const id = randomUUID();
  const email = `db-${id}@example.test`;
  await admin.query(
    `insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
                             raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
     values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, '', now(),
             $3::jsonb, $4::jsonb, now(), now())`,
    [id, email, JSON.stringify(role === "admin" ? { role: "admin" } : {}), JSON.stringify({ display_name: `DB ${role ?? "new"}` })],
  );
  await admin.query(
    `update public.profiles set role = $2::public.app_role, account_status = $3::public.account_status, email = $4 where id = $1`,
    [id, role, status, email],
  );
  for (const [column, value] of Object.entries(profile)) {
    await admin.query(`update public.profiles set ${column} = $2 where id = $1`, [id, value]);
  }
  return { id, email };
}

/**
 * Runs one statement as a user (or anonymously when userId is null) in its own
 * committed transaction, as a PostgREST request would.
 */
export async function as(client, userId, sql, params = []) {
  await client.query("begin");
  try {
    const claims = userId ? { sub: userId, role: "authenticated", aal: "aal1" } : { role: "anon" };
    await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
    await client.query(`set local role ${userId ? "authenticated" : "anon"}`);
    const result = await client.query(sql, params);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
}

/** Runs one statement as the service role (server-side jobs). */
export async function asService(client, sql, params = []) {
  await client.query("begin");
  try {
    await client.query("set local role service_role");
    const result = await client.query(sql, params);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
}

/** A published job owned by ownerId, inserted directly. */
export async function createJob(admin, ownerId, { quota = 1, title = "Fixture job" } = {}) {
  const { rows } = await admin.query(
    `insert into public.job_postings (owner_id, title, description, status, category, district, wage_amount,
                                      wage_unit, duration_days, start_date, end_date, quota, hours_per_day)
     values ($1, $2, 'Synthetic job for database tests.', 'published', 'Logistik', 'Fixture district', 100000,
             'hari', 1, current_date + 1, current_date + 1, $3, 4)
     returning id`,
    [ownerId, title, quota],
  );
  return rows[0].id;
}

/** An open pool owned by ownerId, inserted directly. */
export async function createPool(admin, ownerId, { target = 10, minimum = 2 } = {}) {
  const { rows } = await admin.query(
    `insert into public.pools (owner_id, item_name, category, description, unit, target_quantity, min_threshold,
                               district, deadline)
     values ($1, 'Fixture rice', 'Pangan', 'Synthetic pool for database tests.', 'kg', $2, $3,
             'Fixture district', now() + interval '1 hour')
     returning id`,
    [ownerId, target, minimum],
  );
  return rows[0].id;
}
