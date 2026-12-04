import assert from "node:assert/strict";
import test from "node:test";
import { buildContentSecurityPolicy, supabaseSources } from "./content-security-policy.ts";

function directives(policy) {
  return new Map(policy.split("; ").map((part) => {
    const [name, ...sources] = part.split(" ");
    return [name, sources];
  }));
}

test("connect-src is limited to the configured Supabase project and its realtime socket", () => {
  const policy = directives(buildContentSecurityPolicy({ supabaseUrl: "https://abc123.supabase.co/" }));
  assert.deepEqual(policy.get("connect-src"), ["'self'", "https://abc123.supabase.co", "wss://abc123.supabase.co"]);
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
  assert.deepEqual(policy.get("base-uri"), ["'self'"]);
  assert.deepEqual(policy.get("form-action"), ["'self'"]);
  assert.ok(!policy.get("script-src").includes("'unsafe-eval'"));
  assert.ok(!policy.get("connect-src").includes("ws:"));
});

test("development policy allows eval and the dev-server websocket", () => {
  const policy = directives(buildContentSecurityPolicy({ supabaseUrl: "https://abc123.supabase.co", isDevelopment: true }));
  assert.ok(policy.get("script-src").includes("'unsafe-eval'"));
  assert.ok(policy.get("connect-src").includes("ws:"));
});
