import type { Metadata } from "next";
import { LegalDocument, type LegalSection } from "@/components/legal-document";

export const metadata: Metadata = {
  title: "Kebijakan Privasi | Pull",
  description: "Data pribadi yang diproses Pull, tujuannya, berapa lama disimpan, dan hak Anda.",
};

// Keep this page in line with the retention periods in
// supabase/migrations/202612070001_integrity_privacy_hardening.sql and
// app/api/maintenance/retention/route.ts.
const sections: readonly LegalSection[] = [
  {
    title: "Siapa kami",
    paragraphs: [
      "Pull adalah platform yang mempertemukan UMKM, pekerja lepas, dan supplier. Tim pengelola Pull adalah pengendali data pribadi yang Anda berikan saat memakai layanan ini, sebagaimana dimaksud dalam Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP).",
      "Pertanyaan dan permintaan terkait data pribadi dapat dikirim ke halo@pull.id.",
    ],
  },
  {
    title: "Data yang kami proses",
    items: [
      "Data akun: nama, alamat email, kata sandi (disimpan dalam bentuk hash oleh penyedia autentikasi), peran yang Anda pilih, dan status akun.",
      "Data kontak: nomor WhatsApp dan status verifikasinya.",
      "Data profil usaha (UMKM dan supplier): nama usaha, kategori, deskripsi, alamat, kecamatan, koordinat lokasi, logo, foto produk, situs web, dan metode pembayaran yang Anda tampilkan.",
      "Data profil pekerja: keahlian, preferensi pekerjaan, ketersediaan, dan portofolio.",
      "Dokumen verifikasi identitas (KYC) yang Anda unggah, beserta hasil peninjauannya.",
      "Data transaksi: pool pembelian bersama, pesanan, lowongan, lamaran, penyelesaian pekerjaan, rating, dan notifikasi.",
      "Log aktivitas: masuk dan keluar, perubahan peran, dan tindakan penting di dalam aplikasi, untuk keamanan dan audit.",
      "Data teknis: alamat IP dan user agent browser. Keduanya diubah menjadi hash berkunci sebelum disimpan dan hanya dipakai untuk membatasi percobaan masuk yang berlebihan serta menghitung kunjungan toko satu kali per pengunjung per hari.",
    ],
  },
  {
    title: "Tujuan dan dasar pemrosesan",
    items: [
      "Menjalankan layanan yang Anda minta, seperti membuat akun, mengelola toko, bergabung ke pool, melamar pekerjaan, dan memproses pesanan (pelaksanaan perjanjian).",
      "Memverifikasi identitas dan nomor WhatsApp untuk mengurangi penipuan antarpengguna (kepentingan yang sah).",
      "Menjaga keamanan akun dan platform, termasuk pembatasan percobaan masuk dan log audit (kepentingan yang sah dan kewajiban hukum).",
      "Mengirim ringkasan notifikasi melalui email. Anda dapat mematikannya kapan saja di pengaturan notifikasi (persetujuan).",
      "Menampilkan statistik kunjungan dan kontak kepada pemilik toko tanpa mengungkap identitas pengunjung.",
    ],
  },
  {
    title: "Siapa yang dapat melihat data Anda",
    items: [
      "Publik: profil toko UMKM yang Anda aktifkan, termasuk nama usaha, produk, alamat, dan kontak yang Anda pilih untuk ditampilkan.",
      "Pengguna lain dalam transaksi: misalnya pemilik lowongan melihat lamaran Anda, dan nomor WhatsApp terverifikasi dapat dibuka oleh pengguna yang berhubungan dengan Anda.",
      "Admin Pull: untuk meninjau dokumen KYC dan menangani penyalahgunaan. Dokumen KYC hanya dibuka melalui tautan sementara.",
      "Penyedia layanan yang memproses data atas nama kami: Supabase (basis data, autentikasi, dan penyimpanan berkas), Vercel (hosting aplikasi), Resend (pengiriman email, bila diaktifkan), dan OpenStreetMap (ubin peta; browser Anda mengambilnya langsung sehingga alamat IP Anda terlihat oleh server peta).",
    ],
    paragraphs: [
      "Kami tidak menjual data pribadi dan tidak membagikannya untuk iklan.",
    ],
  },
  {
    title: "Transfer data ke luar negeri",
    paragraphs: [
      "Penyedia layanan di atas dapat menyimpan atau memproses data di luar wilayah Indonesia. Kami hanya memakai penyedia yang menerapkan perlindungan setara, termasuk enkripsi saat transit dan saat disimpan, sesuai ketentuan transfer data dalam UU PDP.",
    ],
  },
  {
    title: "Berapa lama data disimpan",
    items: [
      "Data akun dan profil: selama akun aktif, lalu dihapus atau dianonimkan saat Anda menghapus akun.",
      "Dokumen KYC: dihapus otomatis paling lambat 90 hari setelah keputusan peninjauan. Catatan keputusan tetap disimpan tanpa berkas dokumen.",
      "Log aktivitas dan log kontak: 400 hari.",
      "Notifikasi yang sudah dibaca: 180 hari.",
      "Hash kunjungan dan percobaan masuk: 30 hari dan 1 hari.",
      "Data pesanan dan pembayaran yang masih dibutuhkan pengguna lain disimpan dalam bentuk yang tidak lagi mengidentifikasi Anda.",
    ],
  },
  {
    title: "Hak Anda",
    items: [
      "Mengakses dan memperbaiki data profil melalui halaman pengaturan.",
      "Menghapus akun beserta data Anda melalui menu Hapus akun di halaman pengaturan.",
      "Menarik persetujuan email notifikasi melalui pengaturan notifikasi.",
      "Meminta salinan data, membatasi, atau menolak pemrosesan tertentu dengan mengirim email ke halo@pull.id. Kami menanggapi dalam jangka waktu yang ditetapkan UU PDP.",
      "Mengajukan pengaduan kepada lembaga pengawas pelindungan data pribadi.",
    ],
  },
  {
    title: "Keamanan",
    paragraphs: [
      "Koneksi ke Pull dienkripsi. Akses ke data diatur oleh kebijakan keamanan tingkat baris di basis data sehingga setiap pengguna hanya dapat membaca data yang menjadi haknya. Dokumen KYC disimpan di wadah privat. Jika terjadi kegagalan pelindungan data pribadi, kami memberi tahu Anda dan lembaga terkait paling lambat 3 x 24 jam sesuai UU PDP.",
    ],
  },
  {
    title: "Usia pengguna",
    paragraphs: [
      "Pull ditujukan bagi pengguna berusia 18 tahun ke atas. Kami tidak dengan sengaja memproses data anak.",
    ],
  },
  {
    title: "Perubahan kebijakan",
    paragraphs: [
      "Kami dapat memperbarui kebijakan ini. Perubahan penting akan diumumkan di aplikasi sebelum berlaku. Tanggal berlaku di atas menunjukkan versi terbaru.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <LegalDocument
      title="Kebijakan Privasi"
      effectiveDate="7 Desember 2026"
      summary="Kebijakan ini menjelaskan data pribadi apa yang diproses Pull, untuk apa, siapa yang dapat melihatnya, berapa lama disimpan, dan hak Anda atas data tersebut."
      sections={sections}
    />
  );
}
