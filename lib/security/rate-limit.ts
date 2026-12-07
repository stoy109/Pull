import "server-only";

import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export type RateLimitedAction = "sign-in" | "sign-up" | "password-reset" | "otp-verify" | "otp-resend";

/** Requests allowed per client address and window. */
const LIMITS: Record<RateLimitedAction, { max: number; windowSeconds: number }> = {
  "sign-in": { max: 10, windowSeconds: 300 },
  "sign-up": { max: 5, windowSeconds: 3600 },
  "password-reset": { max: 5, windowSeconds: 3600 },
  "otp-verify": { max: 10, windowSeconds: 300 },
  "otp-resend": { max: 5, windowSeconds: 3600 },
};

/**
 * App-level throttle for the auth Server Actions.
 *
 * Supabase Auth rate-limits by client IP, but these actions call it from the
 * server, so every visitor shares the deployment's address there. This keeps a
 * counter per (action, visitor address) in Postgres instead. The key is an
 * HMAC of the address with a server secret: the table never stores an IP, and
 * a caller cannot target someone else's bucket through the RPC.
 *
 * Fails open (allows the request) if the counter is unavailable, so an outage
 * of this table never locks everyone out; the Supabase limits still apply.
 */
export async function allowAuthAttempt(action: RateLimitedAction): Promise<boolean> {
  const requestHeaders = await headers();
  const address = (requestHeaders.get("x-forwarded-for") ?? requestHeaders.get("x-real-ip") ?? "")
    .split(",")[0]
    ?.trim();
  if (!address) return true;

  const secret = process.env.VIEWER_HASH_SECRET || process.env.CRON_SECRET || "pull-rate-limit";
  const bucket = createHmac("sha256", secret).update(`${action}|${address}`).digest("hex").slice(0, 48);
  const { max, windowSeconds } = LIMITS[action];

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("consume_rate_limit", {
    bucket_key: bucket,
    max_hits: max,
    window_seconds: windowSeconds,
  });
  if (error) {
    console.error("rate limit unavailable", { action, code: error.code });
    return true;
  }
  return data !== false;
}

export const RATE_LIMITED_MESSAGE = "Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.";
