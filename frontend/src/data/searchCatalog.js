// Katalog data untuk pencarian navbar (kategori layanan + tautan navigasi).
// Dipisah dari Navbar.jsx supaya komponen dropdown bisa memakainya tanpa
// membuat import melingkar (Navbar -> NavbarSearch -> Navbar).

export const CATEGORY_ITEMS = {
  futsal: {
    heading: 'Kategori Lapangan Futsal',
    items: [
      { label: 'Futsal Pagi (06:00 – 11:00)', sub: 'Rp 100.000/jam', to: '/pesan?service=futsal&hour=6', badge: '06' },
      { label: 'Futsal Siang (11:00 – 17:00)', sub: 'Rp 100.000/jam', to: '/pesan?service=futsal&hour=12', badge: '12' },
      { label: 'Futsal Sore (17:00 – 19:00)', sub: 'Rp 150.000/jam', to: '/pesan?service=futsal&hour=17', badge: '17' },
      { label: 'Futsal Prime Malam (19:00 – 22:00)', sub: 'Rp 150.000/jam', to: '/pesan?service=futsal&hour=19', badge: '19' },
      { label: 'Futsal Larut (22:00 – 24:00)', sub: 'Rp 150.000/jam', to: '/pesan?service=futsal&hour=22', badge: '22' },
      { label: 'Sparing Komunitas', sub: 'Durasi 2–3 jam', to: '/pesan?service=futsal&hour=20', badge: '2J' },
      { label: 'Paket Akhir Pekan', sub: 'Sabtu & Minggu', to: '/pesan?service=futsal', badge: 'WK' },
      { label: 'Hari Libur Nasional', sub: 'Tarif khusus libur', to: '/pesan?service=futsal', badge: 'HL' },
    ],
  },
  serbaguna: {
    heading: 'Kategori Gedung Serbaguna',
    items: [
      { label: 'Gedung Serbaguna', sub: 'Lihat semua jadwal & tarif', to: '/pesan?service=serbaguna', badge: 'GS', keywords: 'gedung serbaguna acara hajatan' },
      { label: 'Acara Keluarga & Syukuran', sub: 'Rp 300.000/jam', to: '/pesan?service=serbaguna&hour=9', badge: 'AC', keywords: 'hajatan syukuran keluarga gedung' },
      { label: 'Senam Pagi Komunitas', sub: '06:00 – 10:00 WIB', to: '/pesan?service=serbaguna&hour=7', badge: 'SN', keywords: 'senam pagi lansia komunitas' },
      { label: 'Gathering & Rapat Warga', sub: 'Sound system siap', to: '/pesan?service=serbaguna&hour=13', badge: 'GT', keywords: 'rapat rt rw sound system gedung' },
      { label: 'Resepsi / Hajatan Indoor', sub: 'Kapasitas luas', to: '/pesan?service=serbaguna&hour=10', badge: 'RS', keywords: 'resepsi pernikahan indoor gedung' },
      { label: 'Bazar & Kegiatan Sekolah', sub: 'Parkir berpagar', to: '/pesan?service=serbaguna&hour=8', badge: 'BZ', keywords: 'bazar pentas senam sekolah' },
      { label: 'Latihan Ekskul & Pensi', sub: 'Panggung & mic', to: '/pesan?service=serbaguna&hour=15', badge: 'EX', keywords: 'ekskul pramuka pensi latihan' },
    ],
  },
};

// Tautan navigasi yang muncul di dropdown ketika query cocok / kosong.
export const SEARCH_NAV_LINKS = [
  { label: 'Booking Lapangan', sub: 'Pilih tanggal, jam & layanan', to: '/pesan', icon: 'calendar' },
  { label: 'Cek Pesanan & QRIS', sub: 'Status pembayaran pesanan', to: '/qris', icon: 'receipt' },
  { label: 'Fasilitas & Tata Tertib', sub: 'Info venue & peraturan', to: '/fasilitas', icon: 'building' },
  { label: 'Pusat Bantuan', sub: 'FAQ & kontak pengelola', to: '/bantuan', icon: 'help' },
  { label: 'Beranda', sub: 'info venue Lasdo', to: '/', icon: 'home' },
];

// Kode booking terakhir yang dibuat di perangkat ini (dipakai grup Pesanan).
export function readRecentBookingCodes() {
  try {
    const stored = JSON.parse(localStorage.getItem('lasdo_recent_bookings') || '[]');
    return Array.isArray(stored) ? stored.filter((c) => typeof c === 'string' && c.trim()) : [];
  } catch {
    return [];
  }
}

export function looksLikeBookingQuery(q) {
  const trimmed = q.trim();
  if (!trimmed) return false;
  if (/^lff-/i.test(trimmed)) return true;
  if (/^(\+62|62|0)8[0-9\s-]{6,}$/.test(trimmed.replace(/\s/g, ''))) return true;
  return trimmed.replace(/[\s-]/g, '').length >= 6 && /\d/.test(trimmed);
}