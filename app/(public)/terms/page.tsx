import type { Metadata } from "next";
import { LegalDocument, type LegalSection } from "@/components/legal-document";

export const metadata: Metadata = {
  title: "Syarat dan Ketentuan | Pull",
  description: "Aturan penggunaan Pull bagi UMKM, pekerja, dan supplier.",
};

const sections: readonly LegalSection[] = [
  {
    title: "Penerimaan syarat",
    paragraphs: [
      "Dengan membuat akun atau memakai Pull, Anda menyetujui syarat ini dan Kebijakan Privasi Pull. Jika Anda tidak setuju, jangan gunakan layanan ini.",
    ],
  },
  {
    title: "Tentang layanan",
    paragraphs: [
      "Pull mempertemukan UMKM, pekerja lepas, dan supplier untuk pembelian bersama (pool), pesanan ke supplier, dan lowongan kerja jangka pendek. Pull menyediakan sarana; perjanjian jual beli dan perjanjian kerja terjadi langsung di antara pengguna. Pull bukan penjual, pembeli, pemberi kerja, maupun agen dalam transaksi tersebut.",
      "Pembayaran saat ini dilakukan langsung antarpengguna di luar Pull. Pull tidak memegang dana pengguna.",
    ],
  },
  {
    title: "Akun dan peran",
    items: [
      "Anda wajib berusia minimal 18 tahun dan memberikan data yang benar.",
      "Setiap akun memilih satu peran (UMKM, pekerja, atau supplier). Peran tidak dapat diubah sendiri setelah dipilih.",
      "Anda bertanggung jawab menjaga kerahasiaan kata sandi dan semua aktivitas melalui akun Anda. Segera hubungi kami jika akun Anda disalahgunakan.",
      "Verifikasi WhatsApp dan dokumen identitas (KYC) membantu pengguna lain menilai kepercayaan, tetapi bukan jaminan dari Pull atas pengguna tersebut.",
    ],
  },
  {
    title: "Kewajiban pengguna",
    items: [
      "UMKM yang membuka lowongan bertanggung jawab atas deskripsi pekerjaan, upah, keselamatan kerja, dan kepatuhan terhadap peraturan ketenagakerjaan.",
      "Supplier bertanggung jawab atas kebenaran katalog, harga, stok, dan pengiriman barang.",
      "Pekerja bertanggung jawab atas kebenaran profil, keahlian, dan portofolio yang ditampilkan.",
      "Anggota pool berkomitmen membeli jumlah yang mereka masukkan jika pool mencapai target.",
    ],
  },
  {
    title: "Larangan",
    items: [
      "Informasi palsu, penipuan, atau meniru orang lain.",
      "Menawarkan barang atau pekerjaan yang melanggar hukum.",
      "Spam, pengumpulan data pengguna lain, atau manipulasi rating dan statistik.",
      "Mencoba mengakses data yang bukan hak Anda atau mengganggu sistem Pull. Celah keamanan dilaporkan sesuai kebijakan keamanan di repositori Pull, bukan dieksploitasi.",
    ],
  },
  {
    title: "Konten pengguna",
    paragraphs: [
      "Anda tetap memiliki konten yang Anda unggah, seperti logo, foto produk, dan deskripsi. Anda memberi Pull izin untuk menyimpan dan menampilkannya sejauh diperlukan untuk menjalankan layanan. Izin ini berakhir saat konten atau akun Anda dihapus, kecuali untuk catatan transaksi yang masih dibutuhkan pengguna lain.",
    ],
  },
  {
    title: "Penangguhan dan penghapusan akun",
    paragraphs: [
      "Pull dapat menangguhkan akun yang melanggar syarat ini atau membahayakan pengguna lain. Akun yang ditangguhkan tidak dapat mengakses data di dalam aplikasi.",
      "Anda dapat menghapus akun kapan saja melalui halaman pengaturan setelah pesanan, pekerjaan yang diterima, dan pool yang masih berjalan diselesaikan.",
    ],
  },
  {
    title: "Batasan tanggung jawab",
    paragraphs: [
      "Pull disediakan sebagaimana adanya. Sejauh diizinkan hukum, Pull tidak bertanggung jawab atas kerugian yang timbul dari transaksi antarpengguna, kualitas barang atau pekerjaan, maupun gangguan layanan di luar kendali kami. Ketentuan ini tidak membatasi hak Anda sebagai konsumen menurut peraturan perundang-undangan.",
    ],
  },
  {
    title: "Perubahan syarat",
    paragraphs: [
      "Kami dapat memperbarui syarat ini. Perubahan penting akan diumumkan di aplikasi sebelum berlaku. Dengan tetap memakai Pull setelah perubahan berlaku, Anda menyetujui syarat yang baru.",
    ],
  },
  {
    title: "Hukum yang berlaku dan kontak",
    paragraphs: [
      "Syarat ini tunduk pada hukum Republik Indonesia. Sengketa diselesaikan terlebih dahulu secara musyawarah. Pertanyaan dapat dikirim ke halo@pull.id.",
    ],
  },
];

export default function TermsPage() {
  return (
    <LegalDocument
      title="Syarat dan Ketentuan"
      effectiveDate="7 Desember 2026"
      summary="Syarat ini mengatur penggunaan Pull oleh UMKM, pekerja, dan supplier, termasuk tanggung jawab masing-masing pihak."
      sections={sections}
    />
  );
}
