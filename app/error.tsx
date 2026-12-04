"use client";

import { AlertTriangle } from "lucide-react";
import { RetryLoadButton } from "@/components/route-error-feedback";

export default function AppError({
  error,
  retry,
}: Readonly<{ error: Error & { digest?: string }; retry: () => void }>) {
  return (
    <main className="grid min-h-screen place-items-center bg-[#f6f8f5] px-5 py-12">
      <section className="w-full max-w-md rounded-[24px] border border-[#e0e8e3] bg-white p-7 text-center shadow-[0_20px_50px_rgba(23,58,44,.08)]">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#fff1e5] text-[#b36417]">
          <AlertTriangle className="h-5 w-5" />
        </span>
        <h1 className="mt-5 text-xl font-extrabold text-[#19352b]">Terjadi kesalahan</h1>
        <p className="mt-3 text-xs font-medium leading-6 text-[#71817a]">
          Halaman ini gagal dimuat. Coba muat ulang; bila masih gagal, kembali ke beranda dan
          masuk kembali.
        </p>
        {error.digest ? (
          <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#9aa8a1]">
            Kode: {error.digest}
          </p>
        ) : null}
        <RetryLoadButton retry={retry} />
      </section>
    </main>
  );
}
