import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { as, asService, closeAll, connect, createJob, createPool, createUser } from "./helpers.mjs";

let admin;
before(async () => { admin = await connect(); });
after(closeAll);

const settle = (promises) => Promise.allSettled(promises);

// One connection runs one query at a time, so fixtures are created in order.
async function createUsers(count, role) {
  const users = [];
  for (let index = 0; index < count; index += 1) users.push(await createUser(admin, role));
  return users;
}

test("concurrent pool joins never exceed the target quantity", async () => {
  const owner = await createUser(admin, "umkm");
  const poolId = await createPool(admin, owner.id, { target: 10, minimum: 2 });
  const members = await createUsers(6, "umkm");
  const clients = await Promise.all(members.map(() => connect()));

  const results = await settle(members.map((member, index) =>
    as(clients[index], member.id, "select public.join_pool($1, 3)", [poolId])));

  const joined = results.filter((result) => result.status === "fulfilled").length;
  assert.equal(joined, 3);
  for (const result of results.filter((item) => item.status === "rejected")) {
    assert.match(result.reason.message, /exceeds the remaining pool target/);
  }
  const { rows } = await admin.query(
    `select pools.current_quantity, coalesce(sum(members.quantity), 0) as member_total
     from public.pools left join public.pool_members as members on members.pool_id = pools.id
     where pools.id = $1 group by pools.current_quantity`, [poolId]);
  assert.equal(Number(rows[0].current_quantity), 9);
  assert.equal(Number(rows[0].member_total), 9);
});

test("concurrent acceptances never exceed the job quota", async () => {
  const owner = await createUser(admin, "umkm");
  const jobId = await createJob(admin, owner.id, { quota: 2 });
  const workers = await createUsers(5, "pekerja");
  const applicationIds = [];
  for (const worker of workers) {
    const { rows } = await as(admin, worker.id,
      "select public.submit_job_application($1, 'Saya siap bekerja.') as id", [jobId]);
    applicationIds.push(rows[0].id);
  }
  const clients = await Promise.all(applicationIds.map(() => connect()));

  const results = await settle(applicationIds.map((id, index) =>
    as(clients[index], owner.id, "select public.set_application_status($1, 'accepted')", [id])));

  assert.equal(results.filter((result) => result.status === "fulfilled").length, 2);
  const { rows } = await admin.query(
    `select count(*) filter (where status = 'accepted')::int as accepted,
            (select status from public.job_postings where id = $1) as job_status
     from public.job_applications where job_id = $1`, [jobId]);
  assert.deepEqual(rows[0], { accepted: 2, job_status: "closed" });
});

test("overlapping digest runs claim disjoint notifications", async () => {
  const user = await createUser(admin, "pekerja");
  await admin.query(
    `insert into public.notifications (user_id, notification_type, title, body)
     select $1, 'system', 'Fixture ' || n, 'Synthetic notification for database tests.'
     from generate_series(1, 40) as n`, [user.id]);
  const clients = await Promise.all([connect(), connect(), connect()]);

  const batches = await Promise.all(clients.map((client) =>
    asService(client, "select id, user_id from public.claim_pending_notifications(500)")));

  const mine = batches.map((batch) =>
    batch.rows.filter((row) => row.user_id === user.id).map((row) => row.id));
  const all = mine.flat();
  assert.equal(new Set(all).size, all.length, "a notification was claimed twice");
  assert.equal(all.length, 40);
});
