import { NextResponse } from "next/server";

import { authoriseCron } from "@/lib/security/cron-auth";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * Daily data-retention job (Vercel Cron, see vercel.json).
 *
 * - Deletes identity documents from the private `kyc-documents` bucket once a
 *   KYC decision is older than KYC_RETENTION_DAYS (default 90). The submission
 *   row and decision stay as the audit record; only the image or PDF goes.
 * - Purges expired logs and read notifications (purge_expired_records). The
 *   same function also runs from pg_cron where that extension is available.
 *
 * Authenticates like the digest: CRON_SECRET, failing closed.
 */

const KYC_BUCKET = "kyc-documents";
const BATCH_SIZE = 100;
const noStore = { "Cache-Control": "no-store" };

function retentionDays() {
  const value = Number.parseInt(process.env.KYC_RETENTION_DAYS ?? "", 10);
  return Number.isFinite(value) && value >= 30 ? value : 90;
}

export async function GET(request: Request) {
  const auth = authoriseCron(request.headers.get("authorization"), process.env.CRON_SECRET);
  if (auth === "unconfigured") {
    return NextResponse.json({ skipped: "cron-secret-not-configured" }, { status: 503, headers: noStore });
  }
  if (auth === "denied") {
    return NextResponse.json({ error: "Tidak diizinkan." }, { status: 401, headers: noStore });
  }

  let supabase;
  try {
    supabase = createAdminClient();
  } catch {
    return NextResponse.json({ skipped: "service-role-key-not-configured" }, { status: 503, headers: noStore });
  }

  const expired = await supabase.rpc("list_expired_kyc_documents", {
    retention_days: retentionDays(),
    batch_size: BATCH_SIZE,
  });
  if (expired.error) {
    console.error("retention: failed to list expired KYC documents", expired.error.message);
    return NextResponse.json({ error: "Gagal membaca dokumen KYC kedaluwarsa." }, { status: 503, headers: noStore });
  }

  const documents = (expired.data ?? []) as { id: string; storage_path: string }[];
  let kycDeleted = 0;
  if (documents.length > 0) {
    const removal = await supabase.storage.from(KYC_BUCKET).remove(documents.map((document) => document.storage_path));
    if (removal.error) {
      console.error("retention: failed to delete KYC objects", removal.error.message);
    } else {
      const marked = await supabase.rpc("mark_kyc_documents_deleted", {
        target_ids: documents.map((document) => document.id),
      });
      if (marked.error) console.error("retention: failed to mark KYC documents deleted", marked.error.message);
      else kycDeleted = Number(marked.data ?? 0);
    }
  }

  const purge = await supabase.rpc("purge_expired_records");
  if (purge.error) console.error("retention: purge_expired_records failed", purge.error.message);

  return NextResponse.json(
    { kycDocumentsDeleted: kycDeleted, purged: purge.error ? null : purge.data },
    { status: purge.error ? 503 : 200, headers: noStore },
  );
}
