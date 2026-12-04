import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { KYC_BUCKET, KYC_SIGNATURE_BYTES, isTrustedKycObject } from "@/lib/kyc/document-file";

/** Signed links handed to reviewers expire after five minutes. */
export const KYC_SIGNED_URL_SECONDS = 300;

export type StoredKycDocument =
  | { status: "verified"; signedUrl: string }
  | { status: "mismatch" | "unavailable"; signedUrl: null };

async function readHead(response: Response) {
  const head = new Uint8Array(KYC_SIGNATURE_BYTES);
  let filled = 0;
  const reader = response.body?.getReader();
  if (!reader) return head.subarray(0, 0);
  try {
    while (filled < KYC_SIGNATURE_BYTES) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const take = Math.min(value.length, KYC_SIGNATURE_BYTES - filled);
      head.set(value.subarray(0, take), filled);
      filled += take;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  return head.subarray(0, filled);
}

/**
 * Signs a KYC object for an administrator and checks what it really contains.
 *
 * The link is only returned when the stored bytes match the Content-Type the
 * object is served with (see `isTrustedKycObject`). Anything else, including a
 * failed check, returns no link, so a reviewer never opens or approves a file
 * that skipped the upload validation.
 */
export async function inspectStoredKycDocument(
  supabase: SupabaseClient,
  storagePath: string,
): Promise<StoredKycDocument> {
  const { data, error } = await supabase.storage
    .from(KYC_BUCKET)
    .createSignedUrl(storagePath, KYC_SIGNED_URL_SECONDS);
  if (error || !data?.signedUrl) return { status: "unavailable", signedUrl: null };

  try {
    const response = await fetch(data.signedUrl, {
      cache: "no-store",
      headers: { Range: `bytes=0-${KYC_SIGNATURE_BYTES - 1}` },
      signal: AbortSignal.timeout(8_000),
    });
    if (response.status !== 200 && response.status !== 206) {
      await response.body?.cancel().catch(() => undefined);
      return { status: "unavailable", signedUrl: null };
    }
    const head = await readHead(response);
    return isTrustedKycObject(head, response.headers.get("content-type"))
      ? { status: "verified", signedUrl: data.signedUrl }
      : { status: "mismatch", signedUrl: null };
  } catch {
    return { status: "unavailable", signedUrl: null };
  }
}
