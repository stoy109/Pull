import assert from "node:assert/strict";
import test from "node:test";
import {
  STATIC_PAGES,
  STATIC_POLICY_SOURCE,
  buildContentSecurityPolicy,
  createNonce,
  supabaseSources,
  usesNoncePolicy,
} from "./content-security-policy.ts";

function directives(policy) {
  return new Map(policy.split("; ").map((part) => {
    const [name, ...sources] = part.split(" ");
    return [name, sources];
  }));
}

test("connect-src is limited to the Supabase project, its realtime socket and map tiles", () => {
  const policy = directives(buildContentSecurityPolicy({ supabaseUrl: "https://abc123.supabase.co/" }));
  // The service worker fetches tiles itself, so they need connect-src as well as img-src.
  assert.deepEqual(policy.get("connect-src"), ["'self'", "https://abc123.supabase.co", "wss://abc123.supabase.co", "https://*.tile.openstreetmap.org"]);
});

test("falls back to Supabase wildcards when the URL is missing or invalid", () => {
  assert.deepEqual(supabaseSources(undefined), ["https://*.supabase.co", "wss://*.supabase.co"]);
  assert.deepEqual(supabaseSources("not a url"), ["https://*.supabase.co", "wss://*.supabase.co"]);
  assert.deepEqual(supabaseSources("javascript:alert(1)"), ["https://*.supabase.co", "wss://*.supabase.co"]);
});

test("local Supabase over http maps to a ws realtime origin", () => {
  assert.deepEqual(supabaseSources("http://127.0.0.1:54321"), ["http://127.0.0.1:54321", "ws://127.0.0.1:54321"]);
});

test("production policy blocks framing, plugins, base hijacking and eval", () => {
  const policy = directives(buildContentSecurityPolicy({ supabaseUrl: "https://abc123.supabase.co" }));
  assert.deepEqual(policy.get("frame-ancestors"), ["'none'"]);
  assert.deepEqual(policy.get("object-src"), ["'none'"]);
  assert.deepEqual(policy.get("base-uri"), ["'none'"]);
  assert.deepEqual(policy.get("frame-src"), ["'none'"]);
  assert.deepEqual(policy.get("form-action"), ["'self'"]);
  assert.ok(!policy.get("script-src").includes("'unsafe-eval'"));
  assert.ok(!policy.get("connect-src").includes("ws:"));
});

test("development policy allows eval and the dev-server websocket", () => {
  const policy = directives(buildContentSecurityPolicy({ supabaseUrl: "https://abc123.supabase.co", isDevelopment: true }));
  assert.ok(policy.get("script-src").includes("'unsafe-eval'"));
  assert.ok(policy.get("connect-src").includes("ws:"));
});

test("nonce policy drops 'unsafe-inline' scripts and trusts only nonced scripts", () => {
  const policy = directives(buildContentSecurityPolicy({ supabaseUrl: "https://abc123.supabase.co", nonce: "bm9uY2U=" }));
  assert.deepEqual(policy.get("script-src"), ["'self'", "'nonce-bm9uY2U='", "'strict-dynamic'"]);
});

test("static policy keeps inline scripts for prerendered pages", () => {
  const policy = directives(buildContentSecurityPolicy({ supabaseUrl: "https://abc123.supabase.co" }));
  assert.deepEqual(policy.get("script-src"), ["'self'", "'unsafe-inline'"]);
});

test("permissions no flow needs are not granted", () => {
  const policy = directives(buildContentSecurityPolicy({ supabaseUrl: "https://abc123.supabase.co" }));
  assert.deepEqual(policy.get("font-src"), ["'self'"]);
  assert.ok(!policy.get("img-src").includes("blob:"));
  assert.ok(!policy.get("img-src").includes("http:"));
  assert.ok(!policy.get("style-src").includes("'unsafe-eval'"));
});

test("nonces are unguessable and unique per call", () => {
  const nonces = new Set(Array.from({ length: 200 }, () => createNonce()));
  assert.equal(nonces.size, 200);
  for (const nonce of nonces) assert.match(nonce, /^[A-Za-z0-9+/]{22}==$/);
});

test("per-request routes use the nonce policy, prerendered pages do not", () => {
  for (const path of ["/", "/register", "/forgot-password", "/reset-password", "/verify-email", "/verify-reset", "/reset-success", "/admin", "/admin/kyc", "/dashboard", "/dashboard/jobs", "/supplier/store", "/worker/dashboard", "/onboarding/berhasil", "/onboarding/lengkapi-profil", "/umkm/toko-batik", "/verify-phone", "/auth/redirect"]) {
    assert.equal(usesNoncePolicy(path), true, path);
  }
  for (const path of ["/showcase", "/privacy", "/terms", "/onboarding", "/onboarding/pilih-peran", "/administrator", "/dashboards", "/registered", "/auth/confirm", "/sw.js", "/no-such-page"]) {
    assert.equal(usesNoncePolicy(path), false, path);
  }
});

test("next.config static source excludes exactly the nonce routes", () => {
  // next.config prefixes the source with "^"; anchor the same way here.
  const source = new RegExp(`^${STATIC_POLICY_SOURCE}$`);
  for (const path of ["/showcase", "/privacy", "/onboarding", "/onboarding/pilih-peran", "/administrator", "/dashboards", "/auth/confirm", "/sw.js", "/no-such-page"]) {
    assert.equal(source.test(path), true, path);
  }
  for (const path of ["/", "/register", "/forgot-password", "/admin", "/admin/kyc", "/dashboard", "/worker/jobs", "/umkm/toko", "/onboarding/berhasil"]) {
    assert.equal(source.test(path), false, path);
  }
});

test("static pages never fall under the nonce policy", () => {
  for (const path of STATIC_PAGES) assert.equal(usesNoncePolicy(path), false, path);
});
