import "server-only";

import { headers } from "next/headers";
import { deriveViewerKey } from "@/lib/security/viewer-key";

/**
 * Viewer key for the current request (see deriveViewerKey). Vercel sets
 * x-forwarded-for; without a configured secret the key still deduplicates but
 * is only as strong as the fallback, so set VIEWER_HASH_SECRET in production.
 */
export async function getRequestViewerKey() {
  const requestHeaders = await headers();
  return deriveViewerKey({
    address: requestHeaders.get("x-forwarded-for") ?? requestHeaders.get("x-real-ip"),
    userAgent: requestHeaders.get("user-agent"),
    secret: process.env.VIEWER_HASH_SECRET || process.env.CRON_SECRET || "pull-viewer-key",
  });
}
