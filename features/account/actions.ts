"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/access";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { ACCOUNT_DELETION_CONFIRMATION, accountReturnPath } from "./deletion";

const KYC_BUCKET = "kyc-documents";

/**
 * Self-service account deletion (UU PDP right to erasure).
 *
 * 1. get_account_deletion_blocker: open orders, unfinished jobs or active pools
 *    must be settled first, because the counterparties depend on them.
 * 2. withdraw_my_kyc_documents removes the KYC rows (and the verification they
 *    back) and returns the file paths, which the owner may then delete.
 * 3. delete_current_account deletes the auth user, or anonymises and suspends
 *    the profile when order or payment history must be kept.
 */
export async function deleteAccountAction(formData: FormData) {
  const returnTo = accountReturnPath(formData.get("returnTo"));
  const confirmation = formData.get("confirmation");
  if (typeof confirmation !== "string" || confirmation.trim().toUpperCase() !== ACCOUNT_DELETION_CONFIRMATION) {
    redirect(`${returnTo}?account=confirm`);
  }

  const { user } = await requireUser();
  const supabase = await createClient();

  const blocker = await supabase.rpc("get_account_deletion_blocker");
  if (blocker.error) redirect(`${returnTo}?account=failed`);
  if (typeof blocker.data === "string" && blocker.data) redirect(`${returnTo}?account=${blocker.data}`);

  const documents = await supabase.rpc("withdraw_my_kyc_documents");
  if (documents.error) redirect(`${returnTo}?account=failed`);
  const paths = Array.isArray(documents.data) ? documents.data.filter((path): path is string => typeof path === "string") : [];
  if (paths.length > 0) {
    const removal = await supabase.storage.from(KYC_BUCKET).remove(paths);
    if (removal.error) console.error("account deletion: failed to delete KYC files", removal.error.message);
  }

  const deletion = await supabase.rpc("delete_current_account");
  if (deletion.error) {
    const hint = deletion.error.hint;
    redirect(`${returnTo}?account=${hint === "open-orders" || hint === "open-jobs" || hint === "open-pools" ? hint : "failed"}`);
  }

  // Anonymised accounts keep their auth record for the counterparties' order
  // history; ban it so the old password cannot sign in again.
  if (deletion.data === "anonymised" && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const ban = await createAdminClient().auth.admin.updateUserById(user.id, { ban_duration: "876000h" });
    if (ban.error) console.error("account deletion: failed to ban anonymised user", ban.error.message);
  }

  await supabase.auth.signOut();
  redirect("/?account=deleted");
}
