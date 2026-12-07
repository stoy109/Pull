import { Trash2 } from "lucide-react";
import { deleteAccountAction } from "./actions";
import { ACCOUNT_DELETION_CONFIRMATION, ACCOUNT_DELETION_MESSAGES, type AccountReturnPath } from "./deletion";

export function DeleteAccountSection({ returnTo, status }: { returnTo: AccountReturnPath; status?: string | string[] }) {
  const code = Array.isArray(status) ? status[0] : status;
  const message = code ? ACCOUNT_DELETION_MESSAGES[code] : undefined;

  return (
    <section aria-labelledby="delete-account-title" className="mt-5 rounded-[18px] border border-[#efcfd4] bg-white p-5 sm:p-6">
      <p className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#a45a64]">Data pribadi</p>
      <h2 id="delete-account-title" className="mt-1 text-xl font-extrabold text-[#10231d]">Hapus akun</h2>
      <p className="mt-2 max-w-2xl text-xs font-medium leading-6 text-[#6b7b75]">
        Profil, dokumen KYC, preferensi, dan notifikasi Anda dihapus. Jika akun memiliki riwayat pesanan, riwayat itu
        disimpan tanpa identitas Anda untuk pihak transaksi lain. Tindakan ini tidak dapat dibatalkan.
      </p>
      {message ? (
        <p role="alert" className="mt-4 rounded-xl bg-[#fff0f2] p-3 text-xs font-bold text-[#a72e43]">{message}</p>
      ) : null}
      <form action={deleteAccountAction} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <input type="hidden" name="returnTo" value={returnTo} />
        <label className="grid flex-1 gap-2 text-[10px] font-extrabold text-[#6d3a43]">
          Ketik {ACCOUNT_DELETION_CONFIRMATION} untuk mengonfirmasi
          <input
            name="confirmation"
            required
            autoComplete="off"
            pattern={ACCOUNT_DELETION_CONFIRMATION}
            className="h-11 rounded-xl border border-[#e3c2c8] bg-[#fffafa] px-3 text-xs font-semibold text-[#10231d] outline-none focus:border-[#c9707f] focus:ring-4 focus:ring-[#fbe3e7]"
          />
        </label>
        <button className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#a72e43] px-5 text-xs font-extrabold text-white hover:bg-[#8f2537] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#f1c3cb]">
          <Trash2 className="h-4 w-4" aria-hidden="true" /> Hapus akun permanen
        </button>
      </form>
    </section>
  );
}
