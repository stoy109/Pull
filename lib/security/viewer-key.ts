import { createHmac } from "node:crypto";

/**
 * Pseudonymous key for counting a storefront viewer once per day.
 *
 * The client address and user agent are hashed with a server secret, so the
 * database never stores either and the key cannot be reversed by trying every
 * IPv4 address. The UTC day is part of the input, so keys from different days
 * cannot be linked.
 */
export function deriveViewerKey({
  address,
  userAgent,
  secret,
  day = new Date().toISOString().slice(0, 10),
}: {
  address: string | null | undefined;
  userAgent: string | null | undefined;
  secret: string;
  day?: string;
}) {
  const client = (address ?? "").split(",")[0]?.trim() ?? "";
  if (!client) return null;
  return createHmac("sha256", secret)
    .update(`${day}|${client}|${(userAgent ?? "").slice(0, 300)}`)
    .digest("hex")
    .slice(0, 48);
}
