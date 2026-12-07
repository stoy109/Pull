import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { as, closeAll, connect, createUser } from "./helpers.mjs";

let admin;
let client;
let owner;
let slug;

before(async () => {
  admin = await connect();
  client = await connect();
  slug = `db-store-${randomUUID().slice(0, 8)}`;
  owner = await createUser(admin, "umkm", {
    profile: {
      public_slug: slug,
      storefront_enabled: true,
      phone: "081234567890",
      whatsapp_verified_at: new Date(),
    },
  });
});
after(closeAll);

const counters = async () => {
  const { rows } = await admin.query(
    "select profile_views, contact_count from public.profiles where id = $1", [owner.id]);
  return { views: Number(rows[0].profile_views), contacts: Number(rows[0].contact_count) };
};

test("a storefront view counts once per viewer and day", async () => {
  const start = await counters();
  const viewer = randomUUID().replaceAll("-", "");
  const view = async (key) =>
    (await as(client, null, "select public.record_public_profile_view($1, $2) as counted", [slug, key])).rows[0].counted;

  assert.equal(await view(viewer), true);
  assert.equal(await view(viewer), false);
  assert.equal(await view(randomUUID().replaceAll("-", "")), true);
  // Calls without a usable viewer key are not counted.
  assert.equal(await view(null), false);
  assert.equal(await view("short"), false);
  assert.equal((await counters()).views, start.views + 2);
});

test("the owner never inflates their own storefront metrics", async () => {
  const start = await counters();
  await as(client, owner.id, "select public.record_public_profile_view($1)", [slug]);
  await as(client, owner.id, "select public.record_contact_redirect($1, 'whatsapp')", [slug]);
  assert.deepEqual(await counters(), start);
});

test("contact redirects return the WhatsApp link and count once per viewer", async () => {
  const start = await counters();
  const viewer = await createUser(admin, "pekerja");
  const redirect = async () =>
    (await as(client, viewer.id, "select public.record_contact_redirect($1, 'whatsapp') as url", [slug])).rows[0].url;

  assert.equal(await redirect(), "https://wa.me/6281234567890");
  assert.equal(await redirect(), "https://wa.me/6281234567890");
  assert.equal((await counters()).contacts, start.contacts + 1);
});

test("the auth rate limit refuses requests past the window budget", async () => {
  const bucket = `test-${randomUUID()}`;
  const hit = async () =>
    (await as(client, null, "select public.consume_rate_limit($1, 3, 3600) as allowed", [bucket])).rows[0].allowed;
  assert.deepEqual([await hit(), await hit(), await hit(), await hit()], [true, true, true, false]);
});

test("anonymous callers cannot read the engagement or rate-limit tables", async () => {
  await assert.rejects(as(client, null, "select * from public.profile_engagement_events"), /permission denied/);
  await assert.rejects(as(client, null, "select * from public.request_rate_limits"), /permission denied/);
});
