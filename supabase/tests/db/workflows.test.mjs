import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { as, closeAll, connect, createJob, createPool, createUser } from "./helpers.mjs";

let admin;
let client;
before(async () => {
  admin = await connect();
  client = await connect();
});
after(closeAll);

test("a worker can apply again after withdrawing, but holds one open application", async () => {
  const owner = await createUser(admin, "umkm");
  const worker = await createUser(admin, "pekerja");
  const jobId = await createJob(admin, owner.id);
  const apply = async () =>
    (await as(client, worker.id, "select public.submit_job_application($1, 'Saya siap bekerja.') as id", [jobId])).rows[0].id;

  const first = await apply();
  await assert.rejects(apply(), /job_applications_one_open_per_worker_idx|duplicate key/);
  await as(client, worker.id, "select public.set_application_status($1, 'withdrawn')", [first]);
  const second = await apply();
  assert.notEqual(second, first);

  const { rows } = await admin.query(
    "select status from public.job_applications where job_id = $1 and worker_id = $2 order by created_at", [jobId, worker.id]);
  assert.deepEqual(rows.map((row) => row.status), ["withdrawn", "submitted"]);
});

test("deleting an account without history removes or anonymises it", async () => {
  const worker = await createUser(admin, "pekerja", { profile: { phone: "081234567890" } });
  const { rows } = await as(client, worker.id, "select public.delete_current_account() as outcome");
  const outcome = rows[0].outcome;
  assert.ok(["deleted", "anonymised"].includes(outcome), outcome);

  const profile = await admin.query(
    "select email, phone, account_status::text, deleted_at from public.profiles where id = $1", [worker.id]);
  if (outcome === "deleted") {
    assert.equal(profile.rowCount, 0);
  } else {
    const [row] = profile.rows;
    assert.equal(row.email, null);
    assert.equal(row.phone, null);
    assert.equal(row.account_status, "suspended");
    assert.ok(row.deleted_at);
  }
});

test("an account in an open pool cannot be deleted yet", async () => {
  const owner = await createUser(admin, "umkm");
  await createPool(admin, owner.id);
  const { rows } = await as(client, owner.id, "select public.get_account_deletion_blocker() as blocker");
  assert.equal(rows[0].blocker, "open-pools");
  await assert.rejects(
    as(client, owner.id, "select public.delete_current_account()"),
    (error) => error.hint === "open-pools",
  );
});

test("withdrawing KYC documents drops the KYC verification level", async () => {
  const worker = await createUser(admin, "pekerja", {
    profile: { kyc_status: "verified", verification_level: 2, whatsapp_verified_at: new Date() },
  });
  await as(client, worker.id, "select public.withdraw_my_kyc_documents()");
  const { rows } = await admin.query(
    "select kyc_status::text, verification_level from public.profiles where id = $1", [worker.id]);
  assert.deepEqual(rows[0], { kyc_status: "not_submitted", verification_level: 1 });
});

test("a member can leave a pool and its owner can delete it", async () => {
  const owner = await createUser(admin, "umkm");
  const member = await createUser(admin, "umkm");
  const poolId = await createPool(admin, owner.id);

  await as(client, member.id, "select public.join_pool($1, 3)", [poolId]);
  await as(client, member.id, "select public.leave_pool($1)", [poolId]);
  const { rows } = await admin.query("select current_quantity from public.pools where id = $1", [poolId]);
  assert.equal(Number(rows[0].current_quantity), 0);

  await as(client, owner.id, "select public.delete_pool($1)", [poolId]);
  const remaining = await admin.query("select 1 from public.pools where id = $1", [poolId]);
  assert.equal(remaining.rowCount, 0);
});
