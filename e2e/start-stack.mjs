import { cpSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";

// `supabase start` applies every migration in e2e/supabase/migrations on a
// fresh stack, so copy the repository chain in first and replace any stale
// copy from an earlier run.
rmSync("e2e/supabase/migrations", { recursive: true, force: true });
cpSync("supabase/migrations", "e2e/supabase/migrations", { recursive: true });
const cli = "node_modules/supabase/dist/supabase.js";
function local(...args) {
  execFileSync(process.execPath, [cli, ...args, "--workdir", "e2e"], { stdio: "inherit" });
}
local("start", "-x", "imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor");
// Fails if the applied history and the files disagree (e.g. a mis-versioned file).
local("migration", "list", "--local");
