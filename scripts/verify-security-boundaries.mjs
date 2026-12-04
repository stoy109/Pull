// Attacks the database's authorization boundaries the way a signed-in user
// with the public key could: direct PostgREST queries, RPC calls and Storage
// requests, bypassing the Next.js server actions entirely.
//
// It creates and deletes throwaway users, so it only runs against a local
// Supabase stack (`npx supabase start`). Usage:
//
//   SUPABASE_URL=http://127.0.0.1:54321 \
//   SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... \
//   npm run verify:security
//
// Exits non-zero if any boundary does not hold.

import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

import { requireDemoTarget } from "./demo-target.mjs";
import { KYC_SIGNATURE_BYTES, isTrustedKycObject } from "../lib/kyc/document-file.ts";

const url = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!anonKey || !serviceKey) throw new Error("Set SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY for the local stack.");
// Never against a hosted project: this script creates users and writes rows.
requireDemoTarget(url);

const options = { auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false } };
const service = createClient(url, serviceKey, options);
const anon = createClient(url, anonKey, options);
const run = randomUUID().slice(0, 8);
const password = `Sec-${randomUUID()}`;
const created = [];
const results = [];

function check(name, passed, detail = "") {
  results.push({ name, passed });
  console.log(`${passed ? "PASS" : "FAIL"}  ${name}${detail && !passed ? `  (${detail})` : ""}`);
}

const denied = (result) => Boolean(result.error);
const empty = (result) => !result.error && Array.isArray(result.data) && result.data.length === 0;

async function createUser(label, { role, appRole } = {}) {
  const email = `sec-${label}-${run}@pull.test`;
  const { data, error } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: `Security ${label}` },
    app_metadata: appRole ? { role: appRole } : {},
  });
  if (error) throw new Error(`createUser ${label}: ${error.message}`);
  created.push(data.user.id);
  const client = createClient(url, anonKey, options);
  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error) throw new Error(`signIn ${label}: ${signIn.error.message}`);
  if (role) {
    const { error: roleError } = await client.rpc("set_own_role", { requested_role: role });
    if (roleError) throw new Error(`set_own_role ${label}: ${roleError.message}`);
  }
  return { id: data.user.id, client };
}

async function profile(id) {
  const { data, error } = await service.from("profiles").select("*").eq("id", id).single();
  if (error) throw new Error(error.message);
  return data;
}

async function readHead(signedUrl) {
  const response = await fetch(signedUrl, { headers: { Range: `bytes=0-${KYC_SIGNATURE_BYTES - 1}` } });
  const bytes = new Uint8Array(await response.arrayBuffer()).subarray(0, KYC_SIGNATURE_BYTES);
  return { bytes, contentType: response.headers.get("content-type") };
}

try {
  const umkmA = await createUser("umkm-a", { role: "umkm" });
  const umkmB = await createUser("umkm-b", { role: "umkm" });
  const worker = await createUser("worker", { role: "pekerja" });
  const admin = await createUser("admin", { appRole: "admin" });

  // ---------------------------------------------------------------- anon
  check("anon cannot read profiles", denied(await anon.from("profiles").select("id").limit(1)));
  check("anon has no table access on RPC-only tables", denied(await anon.from("job_postings").select("id").limit(1)));
  check("anon cannot call admin RPCs", denied(await anon.rpc("get_admin_users")));
  check("anon cannot call set_own_role", denied(await anon.rpc("set_own_role", { requested_role: "umkm" })));

  // ------------------------------------------------- vertical escalation
  check("set_own_role refuses admin", denied(await umkmA.client.rpc("set_own_role", { requested_role: "admin" })));
  check("set_own_role refuses a second role", denied(await umkmA.client.rpc("set_own_role", { requested_role: "supplier" })));
  check("profiles.role is not client-writable", denied(await umkmA.client.from("profiles").update({ role: "admin" }).eq("id", umkmA.id)));
  check("profiles.account_status is not client-writable", denied(await umkmA.client.from("profiles").update({ account_status: "active" }).eq("id", umkmA.id)));
  await umkmA.client.auth.updateUser({ data: { role: "admin" } });
  check("user_metadata.role cannot grant admin", (await profile(umkmA.id)).role === "umkm");
  for (const [rpc, args] of [
    ["get_admin_users", {}],
    ["get_admin_kyc_queue", { status_filter: null, page_number: 1 }],
    ["review_kyc_submission", { submission_id: randomUUID(), approved: true, review_note: null }],
    ["set_user_account_status", { target_user_id: umkmB.id, requested_status: "suspended" }],
    ["resolve_due_pools", {}],
  ]) {
    check(`non-admin cannot call ${rpc}`, denied(await umkmA.client.rpc(rpc, args)));
  }
  check("worker cannot create job postings", denied(await worker.client.rpc("create_job_posting", { job_title: "Uji lintas role", job_description: "Aksi ini wajib ditolak oleh database." })));

  // ----------------------------------------------- horizontal escalation
  check("cannot read another user's profile", empty(await umkmA.client.from("profiles").select("id").eq("id", umkmB.id)));
  const { data: note } = await service.from("notifications").insert({ user_id: umkmB.id, notification_type: "system", title: "Private", body: "Only for B" }).select("id").single();
  check("cannot read another user's notifications", empty(await umkmA.client.from("notifications").select("id").eq("user_id", umkmB.id)));
  await umkmA.client.rpc("mark_notification_read", { target_notification_id: note.id });
  const { data: noteAfter } = await service.from("notifications").select("read_at").eq("id", note.id).single();
  check("cannot mark another user's notification read", noteAfter.read_at === null);

  // ------------------------------------------------ direct table writes
  check("no direct INSERT into job_postings", denied(await umkmA.client.from("job_postings").insert({ owner_id: umkmA.id, title: "Direct insert", description: "Should never be stored" })));
  check("no direct DELETE on pools (RPC-only table)", denied(await umkmA.client.from("pools").delete().eq("owner_id", umkmB.id)));
  check("no direct UPDATE on kyc_submissions (RPC-only table)", denied(await umkmA.client.from("kyc_submissions").update({ status: "approved" }).eq("user_id", umkmA.id)));

  // ------------------------------------------------ worker preferences
  const preferences = (userId) => ({ user_id: userId, availability: "available", preferred_categories: ["Produksi"], minimum_wage: 100000, radius_km: 10 });
  const ownPreferences = await worker.client.from("worker_preferences").upsert(preferences(worker.id), { onConflict: "user_id" });
  check("worker can save their own preferences", !ownPreferences.error, ownPreferences.error?.message);
  check("worker can update their own preferences", !(await worker.client.from("worker_preferences").upsert({ ...preferences(worker.id), radius_km: 20 }, { onConflict: "user_id" })).error);
  check("non-worker cannot write worker preferences", denied(await umkmA.client.from("worker_preferences").upsert(preferences(umkmA.id), { onConflict: "user_id" })));
  check("cannot write another user's worker preferences", denied(await umkmA.client.from("worker_preferences").insert(preferences(umkmB.id))));
  check("cannot read another user's worker preferences", empty(await umkmA.client.from("worker_preferences").select("user_id").eq("user_id", worker.id)));

  // --------------------------------------------- moderation boundaries
  check("admin cannot suspend themselves", denied(await admin.client.rpc("set_user_account_status", { target_user_id: admin.id, requested_status: "suspended" })));
  check("admin can suspend a user", !denied(await admin.client.rpc("set_user_account_status", { target_user_id: umkmB.id, requested_status: "suspended" })));
  check("suspended user is refused by RPCs", denied(await umkmB.client.rpc("get_my_notifications", {})));
  check("suspended user cannot pick a role", denied(await umkmB.client.rpc("set_own_role", { requested_role: "umkm" })));
  await admin.client.rpc("set_user_account_status", { target_user_id: worker.id, requested_status: "suspended" });
  await worker.client.from("worker_preferences").upsert({ ...preferences(worker.id), radius_km: 50 }, { onConflict: "user_id" });
  const { data: suspendedPreferences } = await service.from("worker_preferences").select("radius_km").eq("user_id", worker.id).single();
  check("suspended worker cannot change preferences", suspendedPreferences.radius_km === 20, `radius_km=${suspendedPreferences.radius_km}`);
  await admin.client.rpc("set_user_account_status", { target_user_id: worker.id, requested_status: "active" });

  // ------------------------------------------ verified WhatsApp number
  await service.from("profiles").update({ phone: "081234567890", whatsapp_verified_at: new Date().toISOString(), verification_level: 1 }).eq("id", umkmA.id);
  await umkmA.client.auth.updateUser({ data: { phone: "0812-3456-7890" } });
  check("re-formatting the verified number keeps verification", (await profile(umkmA.id)).whatsapp_verified_at !== null);
  await umkmA.client.auth.updateUser({ data: { phone: "089999999999" } });
  const swapped = await profile(umkmA.id);
  check("swapping the number via user_metadata clears verification", swapped.phone === "089999999999" && swapped.whatsapp_verified_at === null);

  // ------------------------------------------------------------- KYC
  const html = new Blob(["<html><script>alert(document.domain)</script></html>"], { type: "image/png" });
  const foreignPath = `${umkmB.id}/${randomUUID()}.png`;
  check("cannot upload into another user's KYC folder", denied(await umkmA.client.storage.from("kyc-documents").upload(foreignPath, html, { contentType: "image/png" })));
  const spoofPath = `${worker.id}/${randomUUID()}.png`;
  const upload = await worker.client.storage.from("kyc-documents").upload(spoofPath, html, { contentType: "image/png" });
  const submit = await worker.client.rpc("submit_kyc_record", { kyc_document_type: "KTP", kyc_storage_path: spoofPath, kyc_metadata: {} });
  // Storage + RPC alone accept the spoofed file; the review-time check must catch it.
  console.log(`INFO  direct Storage upload + submit_kyc_record accepted HTML labelled image/png: ${!upload.error && !submit.error ? "yes" : "no"}`);
  if (!upload.error && !submit.error) {
    const { data: signed } = await admin.client.storage.from("kyc-documents").createSignedUrl(spoofPath, 60);
    const head = await readHead(signed.signedUrl);
    check("review-time check rejects a spoofed KYC upload", !isTrustedKycObject(head.bytes, head.contentType));
  } else {
    check("review-time check rejects a spoofed KYC upload", true);
  }
  const png = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d])], { type: "image/png" });
  const goodPath = `${umkmA.id}/${randomUUID()}.png`;
  await umkmA.client.storage.from("kyc-documents").upload(goodPath, png, { contentType: "image/png" });
  const { data: goodSigned } = await admin.client.storage.from("kyc-documents").createSignedUrl(goodPath, 60);
  const goodHead = await readHead(goodSigned.signedUrl);
  check("review-time check accepts a genuine PNG", isTrustedKycObject(goodHead.bytes, goodHead.contentType));
  check("cannot sign another user's KYC document", denied(await umkmB.client.storage.from("kyc-documents").createSignedUrl(goodPath, 60)));
  check("submit_kyc_record refuses another user's path", denied(await umkmB.client.rpc("submit_kyc_record", { kyc_document_type: "NIB", kyc_storage_path: goodPath, kyc_metadata: {} })));

  if (!submit.error) {
    await worker.client.storage.from("kyc-documents").remove([spoofPath]);
    const { data: stillThere } = await service.storage.from("kyc-documents").list(worker.id);
    check("submitted KYC evidence cannot be deleted by its owner", (stillThere ?? []).some((item) => spoofPath.endsWith(item.name)));
  }
  await umkmA.client.storage.from("kyc-documents").remove([goodPath]);
  const { data: afterCleanup } = await service.storage.from("kyc-documents").list(umkmA.id);
  check("unsubmitted uploads can still be cleaned up", !(afterCleanup ?? []).some((item) => goodPath.endsWith(item.name)));
} finally {
  for (const id of created) {
    const { data: objects } = await service.storage.from("kyc-documents").list(id);
    if (objects?.length) await service.storage.from("kyc-documents").remove(objects.map((item) => `${id}/${item.name}`));
    await service.from("kyc_submissions").delete().eq("user_id", id);
    await service.auth.admin.deleteUser(id);
  }
}

const failed = results.filter((result) => !result.passed);
console.log(`\n${results.length - failed.length}/${results.length} security boundary checks passed.`);
if (failed.length) process.exitCode = 1;
