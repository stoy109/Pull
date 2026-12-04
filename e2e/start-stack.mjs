import { cpSync } from "node:fs";
import { execFileSync } from "node:child_process";

cpSync("supabase/migrations", "e2e/supabase/migrations", { recursive: true });
const cli = "node_modules/supabase/dist/supabase.js";
function local(...args) {
  execFileSync(process.execPath, [cli, ...args, "--workdir", "e2e"], { stdio: "inherit" });
}
local("start", "-x", "imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor");
local("migration", "up", "--local");
