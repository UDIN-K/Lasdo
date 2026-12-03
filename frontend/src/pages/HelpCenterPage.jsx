import React, { useState, useMemo } from 'react';
import {
  Search,
  ChevronRight,
  ChevronDown,
  ReceiptText,
  CalendarDays,
  Wallet,
  CreditCard,
  Building2,
  ShieldCheck,
  MessageCircle,
  Clock,
  X,
} from 'lucide-react';

// Ikon merek sudah dihapus dari distribusi lucide-react terbaru; pakai SVG inline.
function InstagramIcon({ className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
    </svg>
  );
}

const TOPICS = [
  { id: 'pesanan', label: 'Pesanan & Pembayaran', icon: ReceiptText, iconBg: 'bg-[#e7f7ec] text-[#006115]' },
  { id: 'slot', label: 'Slot & Jadwal', icon: CalendarDays, iconBg: 'bg-[#f2f4f7] text-slate-600' },
  { id: 'tarif', label: 'Tarif Sewa', icon: Wallet, iconBg: 'bg-amber-50 text-amber-600' },
  { id: 'qris', label: 'QRIS & Konfirmasi', icon: CreditCard, iconBg: 'bg-rose-50 text-rose-600' },
  { id: 'serbaguna', label: 'Gedung Serbaguna', icon: Building2, iconBg: 'bg-blue-50 text-blue-600' },
  { id: 'pengelola', label: 'Akun Pengelola', icon: ShieldCheck, iconBg: 'bg-[#f2f4f7] text-slate-700' },
];

const ARTICLES = [
  {
    id: 'cek-slot',
    topic: 'slot',
    title: 'Cara cek slot jam kosong di Lasdo?',
    answer:
      'Buka halaman utama (Slot Kosong), pilih tanggal dan layanan (Futsal / Gedung Serbaguna). Kartu jam berlabel KOSONG atau PRIME menunjukkan slot yang tersedia — langsung klik untuk mengisi form pemesanan.',
  },
  {
    id: 'buat-pesanan',
    topic: 'pesanan',
    title: 'Cara membuat pesanan booking lapangan?',
    answer:
      'Setelah memilih slot, isi nama pemesan, nomor WhatsApp aktif, durasi sewa (1–5 jam), lalu klik "Buat Pesanan". Sistem langsung mengunci jadwal dan menampilkan kode booking (contoh LFF-2612-015).',
  },
  {
    id: 'bayar-qris',
    topic: 'qris',
    title: 'Bagaimana pembayaran QRIS di Lasdo?',
    answer:
      'Buka menu Pesanan, cari dengan kode booking atau nomor WhatsApp Anda, lalu pindai kode QRIS resmi (NMID ID102026110015099) memakai aplikasi bank atau e-wallet apa pun (GoPay, OVO, Dana, ShopeePay).',
  },
  {
    id: 'status-pesanan',
    topic: 'pesanan',
    title: 'Arti status pesanan (Menunggu Konfirmasi / Dikonfirmasi)?',
    answer:
      '"Menunggu Konfirmasi" = pesanan diterima, menunggu verifikasi pengelola. "Dikonfirmasi" = pengelola sudah menyetujui jadwal. "Selesai" = masa sewa berakhir. "Dibatalkan" = pesanan dibatalkan (hubungi pengelola untuk jadwal ulang).',
  },
  {
    id: 'bentrok',
    topic: 'slot',
    title: 'Bagaimana kalau jadwal bentrok dengan pesanan lain?',
    answer:
      'Sistem otomatis menolak rentang waktu yang bertabrakan dengan pesanan existing (HTTP 409 Conflict). Pilih jam kosong lain atau tanggal berikutnya — slot yang sudah terisi tidak dapat dipilih.',
  },
  {
    id: 'tarif-berubah',
    topic: 'tarif',
    title: 'Apakah tarif bisa berubah setelah pesanan dibuat?',
    answer:
      'Tidak. Tarif langsung dikunci (price locking) saat pesanan dibuat. Perubahan master tarif oleh pengelola hanya berlaku untuk pesanan baru.',
  },
  {
    id: 'reschedule',
    topic: 'pesanan',
    title: 'Bagaimana cara membatalkan atau mengganti jadwal pesanan?',
    answer:
      'Pembatalan atau reschedule maksimal H-1 sebelum jam sewa, dengan menghubungi pengelola langsung via WhatsApp/Instagram. Pesanan yang sudah dibatalkan dapat dibuat ulang untuk jadwal baru.',
  },
  {
    id: 'tarif-malam',
    topic: 'tarif',
    title: 'Mengapa tarif Rabu malam lebih mahal dari pagi?',
    answer:
      'Tarif malam (17:00–24:00) dan akhir pekan/libur nasional menggunakan tarif Rp 150.000/jam untuk mengatur permintaan. Tarif siang (06:00–17:00 hari kerja) Rp 100.000/jam; Gedung Serbaguna Rp 300.000/jam.',
  },
  {
    id: 'serbaguna',
    topic: 'serbaguna',
    title: 'Apa saja yang termasuk sewa Gedung Serbaguna?',
    answer:
      'Ruang indoor luas untuk acara keluarga, syukuran, senam komunitas, gathering, dan bazar. Sudah termasuk sound system, mikrofon, tribun/penonton, dan area parkir berpagar.',
  },
  {
    id: 'pengelola',
    topic: 'pengelola',
    title: 'Bagaimana masuk ke Portal Pengelola?',
    answer:
      'Klik tombol "Portal Pengelola" di header (atau menu Admin di HP), lalu login dengan kredensial pengelola. Di portal Anda dapat mengelola status pesanan, status QRIS, master tarif, prediksi keramaian, dan analitik.',
  },
];

const WA_LINK =
  'https://wa.me/6281234567890?text=Halo%20pengelola%20Lasdo%20Family%20Futsal%2C%20saya%20butuh%20bantuan';

export default function HelpCenterPage() {
  const [query, setQuery] = useState('');
  const [activeTopic, setActiveTopic] = useState(null);
  const [expandedId, setExpandedId] = useState(null);

  const filteredArticles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ARTICLES.filter(
      (a) =>
        (!activeTopic || a.topic === activeTopic) &&
        (!q || a.title.toLowerCase().includes(q) || a.answer.toLowerCase().includes(q))
    );
  }, [query, activeTopic]);

  const resetFilters = () => {
    setQuery('');
    setActiveTopic(null);
  };

  return (
    <div className="bg-white">
      {/* HERO BANNER: Hijau + search pill */}
      <section className="relative bg-gradient-to-br from-[#006115] via-[#006a18] to-[#005212] text-white overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute -top-10 right-6 w-64 h-64 rounded-full border-[28px] border-white/5"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute -bottom-16 left-1/3 w-72 h-72 rounded-full border-[28px] border-white/5"
        />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-9 flex flex-col items-center gap-4">
          <div className="flex items-center gap-2.5">
            <span className="px-3 py-1 rounded-full bg-white text-[#006115] font-heading font-extrabold text-sm">
              Halo
            </span>
            <span className="font-heading font-extrabold text-lg sm:text-2xl tracking-tight">
              Customer Lasdo
            </span>
          </div>
          <div className="relative w-full max-w-xl">
            <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Butuh bantuan apa hari ini?"
              aria-label="Cari artikel bantuan"
              className="w-full h-11 pl-11 pr-10 rounded-full bg-white text-[#1a2029] placeholder:text-slate-400 border border-slate-200 focus:outline-none text-sm"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* KONTEN: Topik kiri + Artikel kanan */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-start">
          {/* KIRI: Topik Bantuan */}
          <div className="lg:col-span-4 lg:sticky lg:top-28">
            <h1 className="font-heading text-2xl font-extrabold text-[#1a2029] tracking-tight">
              Pusat Bantuan
            </h1>
            <h2 className="text-xs font-bold text-slate-500 mt-4 mb-3">Topik Bantuan</h2>
            <div className="grid grid-cols-2 gap-3">
              {TOPICS.map((t) => {
                const Icon = t.icon;
                const active = activeTopic === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTopic(active ? null : t.id)}
                    className={`flex items-center gap-2.5 p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'bg-[#e7f7ec] border-[#00a223] shadow-sm'
                        : 'bg-[#f2f4f7] border-transparent hover:border-slate-300'
                    }`}
                  >
                    <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${t.iconBg}`}>
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="text-[11px] font-bold text-[#1a2029] leading-tight">{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* KANAN: Artikel Bantuan Populer */}
          <div className="lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-xs font-bold text-slate-500">
                {activeTopic
                  ? `Artikel: ${TOPICS.find((t) => t.id === activeTopic)?.label}`
                  : 'Artikel Bantuan Populer'}
              </h2>
              {(query || activeTopic) && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-[11px] font-bold text-[#006115] hover:underline cursor-pointer"
                >
                  Reset filter
                </button>
              )}
            </div>

            {filteredArticles.length === 0 ? (
              <div className="bg-[#f2f4f7] rounded-2xl border border-slate-200 p-8 text-center">
                <p className="text-sm font-bold text-[#1a2029]">Artikel tidak ditemukan</p>
                <p className="text-xs text-slate-500 mt-1">
                  Coba kata kunci lain atau reset filter topik.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredArticles.map((a) => {
                  const expanded = expandedId === a.id;
                  return (
                    <div key={a.id} className="bg-[#f2f4f7] rounded-2xl overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setExpandedId(expanded ? null : a.id)}
                        aria-expanded={expanded}
                        className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left text-xs sm:text-sm text-[#1a2029] font-semibold hover:bg-slate-200/60 transition-colors cursor-pointer"
                      >
                        <span>{a.title}</span>
                        {expanded ? (
                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                      </button>
                      {expanded && (
                        <div className="px-4 pb-4 -mt-1">
                          <p className="text-xs text-slate-600 leading-relaxed border-t border-slate-300/60 pt-3">
                            {a.answer}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* CTA: Hubungi Pengelola */}
        <div className="mt-8 sm:mt-10 relative overflow-hidden rounded-[24px] bg-gradient-to-br from-[#006115] via-[#006a18] to-[#005212] text-white px-6 py-8 sm:px-10 sm:py-10">
          <div
            aria-hidden="true"
            className="pointer-events-none select-none absolute -top-14 -right-10 w-56 h-56 rounded-full border-[24px] border-white/5"
          />
          <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-3">
              <div>
                <p className="text-xs font-bold text-emerald-200">Perlu Bantuan Lain?</p>
                <h2 className="font-heading text-xl sm:text-2xl font-extrabold tracking-tight">
                  Hubungi Pengelola Kami
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={WA_LINK}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white text-[#006115] font-bold text-xs hover:bg-emerald-50 transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Chat WhatsApp</span>
                </a>
                <a
                  href="https://instagram.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border-2 border-white text-white font-bold text-xs hover:bg-white/10 transition-colors"
                >
                  <InstagramIcon className="w-4 h-4" />
                  <span>Chat Instagram</span>
                </a>
              </div>
              <p className="text-[11px] text-emerald-100/90 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Siap membantu dari jam 06:00 - 24:00 setiap hari!
              </p>
            </div>
            <div className="hidden md:flex items-center justify-center w-32 h-32 rounded-full bg-white/10 border-4 border-white/20 shrink-0">
              <ShieldCheck className="w-14 h-14 text-white/80" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}