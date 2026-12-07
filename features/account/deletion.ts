export const ACCOUNT_DELETION_CONFIRMATION = "HAPUS";

const RETURN_PATHS = ["/dashboard/settings", "/supplier/settings", "/worker/settings"] as const;
export type AccountReturnPath = (typeof RETURN_PATHS)[number];

/** Only the three settings pages may receive the result redirect. */
export function accountReturnPath(value: unknown): AccountReturnPath {
  return RETURN_PATHS.find((path) => path === value) ?? "/dashboard/settings";
}

export const ACCOUNT_DELETION_MESSAGES: Record<string, string> = {
  confirm: `Ketik ${ACCOUNT_DELETION_CONFIRMATION} untuk mengonfirmasi penghapusan akun.`,
  "open-orders": "Selesaikan atau batalkan pesanan yang masih berjalan sebelum menghapus akun.",
  "open-jobs": "Selesaikan pekerjaan yang sudah diterima sebelum menghapus akun.",
  "open-pools": "Keluar dari atau tutup pool yang masih aktif sebelum menghapus akun.",
  admin: "Akun administrator dihapus oleh administrator lain.",
  failed: "Akun belum dapat dihapus. Coba lagi beberapa saat lagi.",
};
