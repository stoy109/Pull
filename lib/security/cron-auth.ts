import { createHash, timingSafeEqual } from "node:crypto";

export type CronAuthResult = "ok" | "denied" | "unconfigured";

/**
 * Checks the `Authorization: Bearer <CRON_SECRET>` header Vercel Cron sends.
 * Fails closed: no secret configured means "unconfigured", anything else that
 * does not match means "denied". Fixed-length digests are compared so the
 * response timing reveals nothing about the secret.
 */
export function authoriseCron(authorization: string | null, secret: string | undefined): CronAuthResult {
  if (!secret) return "unconfigured";
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(authorization ?? ""), digest(`Bearer ${secret}`)) ? "ok" : "denied";
}
