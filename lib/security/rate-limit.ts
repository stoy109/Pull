import "server-only";

import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export type RateLimitedAction = "sign-in" | "sign-up" | "password-reset" | "otp-verify" | "otp-resend";

type Limit = { max: number; windowSeconds: number };

/**
 * Attempts allowed per window. `account` limits guessing against one email
 * address; `address` is a looser cap per client IP against credential stuffing
 * across many addresses. It stays well above what one office or carrier NAT
 * produces, because everyone behind it shares the budget.
 */
const LIMITS: Record<RateLimitedAction, { account?: Limit; address: Limit }> = {
  "sign-in": { account: { max: 10, windowSeconds: 300 }, address: { max: 60, windowSeconds: 300 } },
  "sign-up": { address: { max: 20, windowSeconds: 3600 } },
  "password-reset": { account: { max: 5, windowSeconds: 3600 }, address: { max: 20, windowSeconds: 3600 } },
  "otp-verify": { account: { max: 10, windowSeconds: 300 }, address: { max: 60, windowSeconds: 300 } },
  "otp-resend": { account: { max: 5, windowSeconds: 3600 }, address: { max: 20, windowSeconds: 3600 } },
};

/**
 * App-level throttle for the auth Server Actions.
 *
 * Supabase Auth rate-limits by client IP, but these actions call it from the
 * server, so every visitor shares the deployment's address there. This keeps
 * counters per (action, email) and per (action, visitor address) in Postgres
 * instead. Keys are HMACs with a server secret: the table never stores an
 * email or IP, and a caller cannot target someone else's bucket through the
 * RPC.
 *
 * Fails open (allows the request) if the counter is unavailable, so an outage
 * of this table never locks everyone out; the Supabase limits still apply.
 */
export async function allowAuthAttempt(action: RateLimitedAction, email?: string): Promise<boolean> {
  const requestHeaders = await headers();
  const address = (requestHeaders.get("x-forwarded-for") ?? requestHeaders.get("x-real-ip") ?? "")
    .split(",")[0]
    ?.trim();
  const account = email?.trim().toLowerCase();
  const limits = LIMITS[action];

  const checks: Array<{ subject: string; limit: Limit }> = [];
  if (account && limits.account) checks.push({ subject: `account|${account}`, limit: limits.account });
  if (address) checks.push({ subject: `address|${address}`, limit: limits.address });
  if (!checks.length) return true;

  const secret = process.env.VIEWER_HASH_SECRET || process.env.CRON_SECRET || "pull-rate-limit";
  const supabase = await createClient();
  const results = await Promise.all(
    checks.map(async ({ subject, limit }) => {
      const bucket = createHmac("sha256", secret).update(`${action}|${subject}`).digest("hex").slice(0, 48);
      const { data, error } = await supabase.rpc("consume_rate_limit", {
        bucket_key: bucket,
        max_hits: limit.max,
        window_seconds: limit.windowSeconds,
      });
      if (error) {
        console.error("rate limit unavailable", { action, code: error.code });
        return true;
      }
      return data !== false;
    }),
  );
  return results.every(Boolean);
}

export const RATE_LIMITED_MESSAGE = "Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.";
