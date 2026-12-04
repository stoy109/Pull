import { execFileSync, spawnSync } from "node:child_process";
import { api, site } from "./local.mjs";

const publicOnly = process.argv[2] === "--public";
let keys = {};
if (!publicOnly) {
  const output = execFileSync(process.execPath, [
    "node_modules/supabase/dist/supabase.js", "status", "--workdir", "e2e", "-o", "json",
  ], { encoding: "utf8" });
  keys = JSON.parse(output);
  if (keys.API_URL !== api || !keys.ANON_KEY || !keys.SERVICE_ROLE_KEY) {
    throw new Error("Expected credentials from the pull-playwright Docker stack.");
  }
}
const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: api,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: keys.ANON_KEY ?? "offline-public-tests",
  SUPABASE_SERVICE_ROLE_KEY: keys.SERVICE_ROLE_KEY ?? "",
  NEXT_PUBLIC_SITE_URL: site,
  SITE_URL: site,
  RESEND_API_KEY: "",
  CRON_SECRET: "",
  POSTAL_LOOKUP_API_URL: "http://127.0.0.1:55429",
  NEXT_PUBLIC_PHONE_VERIFICATION_ENABLED: "false",
  NEXT_TELEMETRY_DISABLED: "1",
};
const args = publicOnly ? ["--project=desktop-public", "--project=mobile-public", ...process.argv.slice(3)] : process.argv.slice(2);
execFileSync(process.execPath, ["node_modules/next/dist/bin/next", "build", "--webpack"], { env, stdio: "inherit" });
const result = spawnSync(process.execPath, ["node_modules/@playwright/test/cli.js", "test", ...args], { env, stdio: "inherit" });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
