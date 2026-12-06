import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Search,
  Bell,
  UserCog,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  CalendarDays,
  ReceiptText,
  Gift,
  Building2,
  HelpCircle,
  Megaphone,
  ShieldCheck,
  ClipboardCheck,
  QrCode,
  Home,
  X,
  Check,
  CheckCheck,
  LogOut,
  Loader2,
  Save,
} from 'lucide-react';
import venueCourtImg from '../assets/images/venue_futsal_court_1795716184209.jpg';
import hallImg from '../assets/images/venue_multipurpose_hall_1795716184581.jpg';
import { lookupBooking, fetchProfile, updateProfile } from '../services/api';
import { account } from '../services/appwrite';

function formatNotifTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday = d.toDateString() === yesterday.toDateString();
  const time = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(d);
  if (sameDay) return `Hari ini, ${time}`;
  if (isYesterday) return `Kemarin, ${time}`;
  const date = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
  return `${date}, ${time}`;
}

const STATIC_NOTIFICATIONS = [
  {
    id: 'promo-tarif-pagi',
    type: 'promo',
    title: 'Tarif Hemat Pagi!',
    body: 'Sewa lapangan futsal mulai Rp 100.000/jam untuk jam 06:00–11:00 WIB. Booking sebelum penuh!',
  },
  {
    id: 'pengumuman-jam-operasional',
    type: 'pengumuman',
    title: 'Jam Operasional Terbaru',
    body: 'Lasdo Family Futsal kini buka 06:00–24:00 WIB setiap hari. 18 slot tersedia setiap hari!',
  },
];

function IndonesiaFlagIcon() {
  return (
    <svg viewBox="0 0 20 14" className="w-4 h-3 rounded-[2px] border border-slate-200 shrink-0" aria-hidden="true">
      <rect width="20" height="7" y="0" fill="#e11d48" />
      <rect width="20" height="7" y="7" fill="#ffffff" />
    </svg>
  );
}

function USFlagIcon() {
  return (
    <svg viewBox="0 0 20 14" className="w-4 h-3 rounded-[2px] border border-slate-200 shrink-0" aria-hidden="true">
      <rect width="20" height="14" fill="#ffffff" />
      {[0, 2, 4, 6, 8, 10, 12].map((y) => (
        <rect key={y} width="20" height="1" y={y} fill="#b91c1c" />
      ))}
      <rect width="9" height="7" fill="#1e3a8a" />
      <circle cx="2" cy="2" r="0.5" fill="#ffffff" />
      <circle cx="4.5" cy="2" r="0.5" fill="#ffffff" />
      <circle cx="7" cy="2" r="0.5" fill="#ffffff" />
      <circle cx="3.2" cy="4" r="0.5" fill="#ffffff" />
      <circle cx="5.8" cy="4" r="0.5" fill="#ffffff" />
      <circle cx="2" cy="6" r="0.5" fill="#ffffff" />
      <circle cx="4.5" cy="6" r="0.5" fill="#ffffff" />
      <circle cx="7" cy="6" r="0.5" fill="#ffffff" />
    </svg>
  );
}

// String chrome untuk bahasa pilihan pengguna (ID default; EN penuh untuk header/nav).
const NAV_STRINGS = {
  id: {
    langAria: 'Ganti bahasa',
    langHeader: 'Bahasa / Language',
    searchPlaceholder: 'Cari kode booking (misal LFF-2611-001) atau no. HP...',
    searchPlaceholderMobile: 'Cari kode booking atau no. HP...',
    pengelola: 'Pengelola',
    navKategori: 'Kategori',
    navBooking: 'Booking Lapangan',
    navPesanan: 'Pesanan',
    navFasilitasTataTertib: 'Fasilitas & Tata Tertib',
    navPusatBantuan: 'Pusat Bantuan',
    notifTitle: 'Notifikasi',
    notifEmpty: 'Belum ada notifikasi',
    tabSemua: 'Semua',
    tabPesanan: 'Pesanan',
    tabPromo: 'Promo',
    tabPengumuman: 'Pengumuman',
    markAllRead: 'Tandai Semua Dibaca',
    seeMore: 'Lihat Selengkapnya →',
    announce1: 'Buka setiap hari',
    announce2: '06:00 – 24:00 WIB',
    announce3: 'Booking bebas bentrok &',
    announce4: 'tarif otomatis terkunci!',
    bookNow: 'Pesan Sekarang →',
    mobileSlot: 'Slot',
    mobilePesan: 'Pesan',
    mobileQRIS: 'QRIS',
    mobileAdmin: 'Admin',
  },
  en: {
    langAria: 'Change language',
    langHeader: 'Bahasa / Language',
    searchPlaceholder: 'Search booking code (e.g. LFF-2611-001) or phone no...',
    searchPlaceholderMobile: 'Search booking code or phone no...',
    pengelola: 'Manager',
    navKategori: 'Categories',
    navBooking: 'Book Field',
    navPesanan: 'Orders',
    navFasilitasTataTertib: 'Facilities & Rules',
    navPusatBantuan: 'Help Center',
    notifTitle: 'Notifications',
    notifEmpty: 'No notifications yet',
    tabSemua: 'All',
    tabPesanan: 'Orders',
    tabPromo: 'Promo',
    tabPengumuman: 'Announcements',
    markAllRead: 'Mark All Read',
    seeMore: 'View More →',
    announce1: 'Open daily',
    announce2: '06:00 – 24:00 WIB',
    announce3: 'Conflict-free booking &',
    announce4: 'auto price locking!',
    bookNow: 'Book Now →',
    mobileSlot: 'Slots',
    mobilePesan: 'Book',
    mobileQRIS: 'QRIS',
    mobileAdmin: 'Admin',
  },
};

const CATEGORY_ITEMS = {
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
      { label: 'Acara Keluarga & Syukuran', sub: 'Rp 300.000/jam', to: '/pesan?service=serbaguna&hour=9', badge: 'AC' },
      { label: 'Senam Pagi Komunitas', sub: '06:00 – 10:00 WIB', to: '/pesan?service=serbaguna&hour=7', badge: 'SN' },
      { label: 'Gathering & Rapat Warga', sub: 'Sound system siap', to: '/pesan?service=serbaguna&hour=13', badge: 'GT' },
      { label: 'Resepsi / Hajatan Indoor', sub: 'Kapasitas luas', to: '/pesan?service=serbaguna&hour=10', badge: 'RS' },
      { label: 'Bazar & Kegiatan Sekolah', sub: 'Parkir berpagar', to: '/pesan?service=serbaguna&hour=8', badge: 'BZ' },
      { label: 'Latihan Ekskul & Pensi', sub: 'Panggung & mic', to: '/pesan?service=serbaguna&hour=15', badge: 'EX' },
    ],
  },
};

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [activeCategoryTab, setActiveCategoryTab] = useState('futsal');
  const [quickCode, setQuickCode] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifTab, setNotifTab] = useState('semua');
  const [notifications, setNotifications] = useState(STATIC_NOTIFICATIONS);
  const [readIds, setReadIds] = useState(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem('lasdo_read_notifications') || '[]'));
    } catch {
      return new Set();
    }
  });
  const [lang, setLang] = useState(() => {
    try {
      return localStorage.getItem('lasdo_lang') || 'id';
    } catch {
      return 'id';
    }
  });
  const [customer, setCustomer] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('lasdo_customer') || 'null');
    } catch {
      return null;
    }
  });
  const [customerMenuOpen, setCustomerMenuOpen] = useState(false);
  const [customerView, setCustomerView] = useState('menu');
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSaved, setProfileSaved] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const menuRef = useRef(null);
  const notifRef = useRef(null);
  const categoryRef = useRef(null);
  const customerRef = useRef(null);
  const location = useLocation();
  const isAdmin = location.pathname.startsWith('/admin');

  // Muat notifikasi pesanan dari booking terbaru di browser ini
  const loadNotifications = useCallback(async () => {
    let recent = [];
    try {
      recent = JSON.parse(localStorage.getItem('lasdo_recent_bookings') || '[]');
    } catch {
      recent = [];
    }
    if (!Array.isArray(recent) || recent.length === 0) return;

    const results = await Promise.allSettled(recent.map((code) => lookupBooking(code)));

    const orderNotifs = [];
    const seen = new Set();
    for (const r of results) {
      if (r.status !== 'fulfilled' || !r.value) continue;
      const b = r.value;
      if (seen.has(b.booking_code)) continue;
      seen.add(b.booking_code);

      const time = formatNotifTime(b.updated_at || b.created_at);
      const payLabel = b.payment_method === 'Transfer Bank' ? 'Transfer Bank' : 'QRIS';
      let title = 'Pesanan terkirim! 🎉';
      let body = `Order ${b.booking_code} menunggu pembayaran ${payLabel}, yuk selesaikan sekarang! • ${time}`;
      if (b.booking_status === 'Dibatalkan') {
        title = 'Pesananmu dibatalkan';
        body = `Order ${b.booking_code} telah dibatalkan. Hubungi pengelola untuk jadwal ulang. • ${time}`;
      } else if (b.payment_status === 'Belum Bayar') {
        title = 'Pesanan terkirim! 🎉';
        body = `Order ${b.booking_code} menunggu pembayaran ${payLabel}, yuk selesaikan sekarang! • ${time}`;
      } else if (b.booking_status === 'Dikonfirmasi') {
        title = 'Pesananmu diproses nih!';
        body = `Order ${b.booking_code} sudah dikonfirmasi pengelola. • ${time}`;
      } else {
        title = 'Pembayaran lunas! ✅';
        body = `Order ${b.booking_code} lunas. Sampai jumpa di arena! • ${time}`;
      }

      orderNotifs.push({
        id: `order-${b.booking_code}-${b.updated_at || b.created_at || ''}`,
        type: 'pesanan',
        title,
        body,
      });
    }

    setNotifications((prev) => {
      const dynamic = orderNotifs.filter(
        (n) => !prev.some((p) => p.id === n.id)
      );
      return [...dynamic, ...prev];
    });
  }, []);

  useEffect(() => {
    loadNotifications();
    const onBookingUpdated = () => {
      loadNotifications();
    };
    window.addEventListener('lasdo:booking-updated', onBookingUpdated);
    return () => {
      window.removeEventListener('lasdo:booking-updated', onBookingUpdated);
    };
  }, [loadNotifications]);

  useEffect(() => {
    setMenuOpen(false);
    setCategoryOpen(false);
    setNotifOpen(false);
    closeCustomerMenu();
  }, [location.pathname, location.search]);

  // Segarkan data pelanggan kalau profil diedit di halaman lain (Edit Profil).
  useEffect(() => {
    const onCustomerUpdated = () => {
      try {
        setCustomer(JSON.parse(localStorage.getItem('lasdo_customer') || 'null'));
      } catch {
        setCustomer(null);
      }
    };
    window.addEventListener('lasdo:customer-updated', onCustomerUpdated);
    return () => {
      window.removeEventListener('lasdo:customer-updated', onCustomerUpdated);
    };
  }, []);

  // Datang dari Dashboard lewat tombol "Edit Profil" (?akun=edit):
  // buka dropdown akun langsung di tampilan edit, lalu bersihkan query.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('akun') !== 'edit' || !customer) return;
    setCustomerMenuOpen(true);
    openEditProfile();
    window.history.replaceState(null, '', location.pathname);
    // Sengaja hanya saat mount; aksi edit adalah idempoten per halaman.
  }, []);
  useEffect(() => {
    const onCustomerUpdated = () => {
      try {
        setCustomer(JSON.parse(localStorage.getItem('lasdo_customer') || 'null'));
      } catch {
        setCustomer(null);
      }
    };
    window.addEventListener('lasdo:customer-updated', onCustomerUpdated);
    return () => {
      window.removeEventListener('lasdo:customer-updated', onCustomerUpdated);
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
      if (categoryRef.current && !categoryRef.current.contains(e.target)) {
        setCategoryOpen(false);
      }
      if (customerRef.current && !customerRef.current.contains(e.target)) {
        closeCustomerMenu();
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setCategoryOpen(false);
        setMenuOpen(false);
        setNotifOpen(false);
        closeCustomerMenu();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const unreadCount = notifications.filter((n) => !readIds.has(n.id)).length;

  const markAllNotifRead = () => {
    const next = new Set(readIds);
    notifications.forEach((n) => next.add(n.id));
    setReadIds(next);
    try {
      localStorage.setItem('lasdo_read_notifications', JSON.stringify([...next]));
    } catch {
      // ignore storage errors
    }
  };

  const t = (key) => (NAV_STRINGS[lang] && NAV_STRINGS[lang][key]) || NAV_STRINGS.id[key] || key;

  const closeCustomerMenu = () => {
    setCustomerMenuOpen(false);
    setCustomerView('menu');
  };

  const openEditProfile = async () => {
    setCustomerView('edit');
    setProfileError('');
    setProfileSaved(false);
    setProfileLoading(true);
    // Isi cepat dari cache lokal, lalu segarkan dari server.
    const cached = (() => {
      try {
        return JSON.parse(localStorage.getItem('lasdo_customer') || 'null');
      } catch {
        return null;
      }
    })();
    setEditName((cached && cached.name) || '');
    setEditPhone((cached && cached.phone) || '');
    try {
      const fresh = await fetchProfile();
      setEditName(fresh.name || '');
      setEditPhone(fresh.phone || '');
    } catch (err) {
      // Tetap pakai data cache kalau server gagal (mis. sesi kedaluwarsa).
      setProfileError(err.message || 'Gagal memuat profil terbaru; memuat data tersimpan.');
    } finally {
      setProfileLoading(false);
    }
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileError('');
    setProfileSaved(false);
    try {
      const nextName = editName.trim();
      if (!nextName) {
        throw new Error('Nama tampilan tidak boleh kosong.');
      }
      const updated = await updateProfile({ name: nextName, phone: editPhone.trim() });
      const current = (() => {
        try {
          return JSON.parse(localStorage.getItem('lasdo_customer') || 'null') || {};
        } catch {
          return {};
        }
      })();
      const merged = { ...current, ...updated };
      localStorage.setItem('lasdo_customer', JSON.stringify(merged));
      setCustomer(merged);
      window.dispatchEvent(new Event('lasdo:customer-updated'));
      setProfileSaved(true);
    } catch (err) {
      setProfileError(err.message || 'Gagal menyimpan perubahan.');
    } finally {
      setProfileSaving(false);
    }
  };

  // Keluar harus benar-benar menghapus sesi Appwrite, bukan hanya cache lokal.
  // Kalau sesi Appwrite tetap hidup, halaman /masuk akan langsung mengembalikan
  // user ke /dashboard (auto-login) — itulah bug "keluar lalu masuk balik lagi".
  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await account.deleteSession({ sessionId: 'current' });
    } catch {
      // sesi mungkin sudah habis — lanjut bersihkan lokal
    }
    localStorage.removeItem('lasdo_customer');
    localStorage.removeItem('lasdo_customer_token');
    setCustomer(null);
    try {
      window.dispatchEvent(new Event('lasdo:customer-updated'));
    } catch {
      // abaikan
    }
    closeCustomerMenu();
    window.location.replace('/');
  };

  const selectLang = (code) => {
    setLang(code);
    try {
      localStorage.setItem('lasdo_lang', code);
    } catch {
      // ignore storage errors
    }
    document.documentElement.lang = code;
    setMenuOpen(false);
  };

  const notifTabs = [
    { key: 'semua', label: t('tabSemua') },
    { key: 'pesanan', label: t('tabPesanan') },
    { key: 'promo', label: t('tabPromo') },
    { key: 'pengumuman', label: t('tabPengumuman') },
  ];
  const notifCount = (key) =>
    key === 'semua' ? notifications.length : notifications.filter((n) => n.type === key).length;
  const visibleNotifs = notifications.filter((n) => notifTab === 'semua' || n.type === notifTab);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const q = quickCode.trim();
    if (!q) {
      window.location.href = '/qris';
      return;
    }
    window.location.href = `/qris?q=${encodeURIComponent(q)}`;
  };

  if (isAdmin) {
    return (
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-xs">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 shrink-0 group">
            <span className="w-8 h-8 rounded-full bg-[#00a223] text-white font-heading font-extrabold text-sm flex items-center justify-center group-hover:bg-[#006115] transition-colors">
              L
            </span>
            <span className="font-heading font-extrabold text-lg tracking-tight text-[#1a2029]">
              lasdo<span className="text-[#006115]">futsal</span>
            </span>
          </Link>
          <Link
            to="/"
            className="px-4 py-2 text-xs font-bold rounded-full bg-[#00a223] hover:bg-[#006115] text-white transition-colors"
          >
            Tampilan Customer
          </Link>
        </div>
      </header>
    );
  }

  const currentCategory = CATEGORY_ITEMS[activeCategoryTab] || CATEGORY_ITEMS.futsal;

  return (
    <>
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
        {/* TIER 1: Primary Bar */}
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-3 sm:gap-5 h-15 sm:h-16">
            {/* Brand Logo */}
            <Link to="/" className="flex items-center gap-2 shrink-0 group">
              <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#00a223] text-white flex items-center justify-center shadow-xs group-hover:bg-[#006115] transition-colors">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="w-4.5 h-4.5">
                  <polygon points="12 2 20 7 20 17 12 22 4 17 4 7" />
                  <path d="M9.5 8.5v7h5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <span className="font-heading font-extrabold text-lg sm:text-xl tracking-tight text-[#1a2029] whitespace-nowrap">
                lasdo<span className="text-[#006115]">futsal</span>
              </span>
            </Link>

            {/* Center Search Pill */}
            <form onSubmit={handleSearchSubmit} className="hidden sm:flex flex-1 max-w-2xl">
              <div className="relative w-full">
                <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={quickCode}
                  onChange={(e) => setQuickCode(e.target.value)}
                  placeholder={t('searchPlaceholder')}
                  aria-label={t('searchPlaceholder')}
                  className="w-full h-10 pl-10 pr-4 rounded-full bg-white border border-slate-200 text-xs sm:text-sm text-[#1a2029] placeholder:text-slate-400 focus:border-[#00a223] focus:outline-none transition-colors shadow-[0_1px_2px_rgba(26,32,41,0.04)]"
                />
              </div>
            </form>

            {/* Right Utility Group */}
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => setNotifOpen((prev) => !prev)}
                  aria-label={t('notifTitle')}
                  aria-expanded={notifOpen}
                  className="relative p-2 text-[#1a2029] hover:bg-[#f2f4f7] rounded-full transition-colors cursor-pointer"
                >
                  <Bell className="w-5 h-5 fill-[#1a2029]" />
                  {unreadCount > 0 && (
                    <span className="absolute top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#df2929] text-white text-[10px] font-extrabold flex items-center justify-center ring-2 ring-white tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 top-full mt-2 w-[min(92vw,380px)] bg-white rounded-2xl shadow-2xl border border-slate-200 z-50 overflow-hidden">
                    {/* Panel Header */}
                    <div className="px-4 pt-3.5 pb-2 border-b border-slate-100 flex items-center justify-between">
                      <h3 className="font-heading font-extrabold text-sm text-[#1a2029]">{t('notifTitle')}</h3>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        aria-label={t('notifTitle') + ' — tutup'}
                        className="p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-[#f2f4f7] cursor-pointer md:hidden"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Tabs Row (Semua / Pesanan / Promo / Pengumuman) */}
                    <div className="flex items-center gap-4 px-4 pt-2 text-[11px] font-bold border-b border-slate-100">
                      {notifTabs.map((tab) => {
                        const active = notifTab === tab.key;
                        return (
                          <button
                            key={tab.key}
                            type="button"
                            onClick={() => setNotifTab(tab.key)}
                            className={`flex items-center gap-1 pb-2 border-b-2 transition-colors cursor-pointer ${
                              active
                                ? 'border-[#00a223] text-[#006115]'
                                : 'border-transparent text-slate-500 hover:text-[#1a2029]'
                            }`}
                          >
                            <span>{tab.label}</span>
                            <span
                              className={`min-w-[16px] h-4 px-1 rounded-full text-[9px] font-extrabold flex items-center justify-center tabular-nums ${
                                active ? 'bg-[#e7f7ec] text-[#006115]' : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {notifCount(tab.key)}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Notification Cards */}
                    <div className="max-h-[340px] overflow-y-auto divide-y divide-slate-100">
                      {visibleNotifs.length === 0 ? (
                        <div className="py-10 text-center">
                          <Bell className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                          <p className="text-xs font-semibold text-slate-500">{t('notifEmpty')}</p>
                        </div>
                      ) : (
                        visibleNotifs.map((n) => {
                          const isUnread = !readIds.has(n.id);
                          const NotifIcon = n.type === 'promo' ? Gift : n.type === 'pengumuman' ? Megaphone : ReceiptText;
                          return (
                            <Link
                              key={n.id}
                              to="/qris"
                              onClick={() => setNotifOpen(false)}
                              className={`flex items-start gap-3 px-4 py-3 hover:bg-[#f2f4f7] transition-colors ${
                                isUnread ? 'bg-[#f6fbf7]' : ''
                              }`}
                            >
                              <span
                                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                                  n.type === 'promo'
                                    ? 'bg-[#e7f7ec] text-[#00a223]'
                                    : n.type === 'pengumuman'
                                    ? 'bg-[#f2f4f7] text-slate-600'
                                    : 'bg-[#f2f4f7] text-slate-700'
                                }`}
                              >
                                <NotifIcon className="w-4 h-4" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <p className="text-xs font-extrabold text-[#1a2029] leading-tight">{n.title}</p>
                                  {isUnread && <span className="w-1.5 h-1.5 rounded-full bg-[#df2929] shrink-0" />}
                                </div>
                                <p className="text-[11px] text-slate-500 leading-snug mt-0.5 line-clamp-2">{n.body}</p>
                              </div>
                            </Link>
                          );
                        })
                      )}
                    </div>

                    {/* Footer Actions */}
                    <div className="px-4 py-2.5 border-t border-slate-100 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={markAllNotifRead}
                        disabled={unreadCount === 0}
                        className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600 hover:text-[#006115] disabled:text-slate-300 disabled:hover:text-slate-300 transition-colors cursor-pointer"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>{t('markAllRead')}</span>
                      </button>
                      <Link
                        to="/qris"
                        onClick={() => setNotifOpen(false)}
                        className="text-[11px] font-extrabold text-[#006115] hover:underline"
                      >
                        {t('seeMore')}
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  aria-expanded={menuOpen}
                  aria-label={t('langAria')}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border border-slate-200 bg-white hover:bg-[#f2f4f7] transition-colors cursor-pointer"
                >
                  {lang === 'id' ? <IndonesiaFlagIcon /> : <USFlagIcon />}
                  <span className="text-xs font-bold text-[#1a2029]">{lang === 'id' ? 'ID' : 'EN'}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-56 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-50">
                    <p className="px-3.5 pt-1 pb-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                      {t('langHeader')}
                    </p>
                    <button
                      type="button"
                      onClick={() => selectLang('id')}
                      className={`w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                        lang === 'id' ? 'bg-[#e7f7ec] text-[#006115]' : 'text-[#1a2029] hover:bg-[#f2f4f7]'
                      }`}
                    >
                      <IndonesiaFlagIcon />
                      <span>Bahasa Indonesia</span>
                      {lang === 'id' && <Check className="w-3.5 h-3.5 ml-auto text-[#00a223]" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => selectLang('en')}
                      className={`w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                        lang === 'en' ? 'bg-[#e7f7ec] text-[#006115]' : 'text-[#1a2029] hover:bg-[#f2f4f7]'
                      }`}
                    >
                      <USFlagIcon />
                      <span>English</span>
                      {lang === 'en' && <Check className="w-3.5 h-3.5 ml-auto text-[#00a223]" />}
                    </button>
                  </div>
                )}

              </div>

              <span className="hidden md:block h-6 border-r border-dashed border-slate-200" />

              {customer ? (
                <div className="relative" ref={customerRef}>
                  <button
                    type="button"
                    onClick={() => setCustomerMenuOpen((prev) => !prev)}
                    aria-expanded={customerMenuOpen}
                    aria-label="Akun saya"
                    className="flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full border border-slate-200 bg-white hover:bg-[#f2f4f7] transition-colors cursor-pointer"
                  >
                    <span className="w-7 h-7 rounded-full bg-[#00a223] text-white font-extrabold text-[11px] flex items-center justify-center shrink-0">
                      {(customer.name || customer.email || 'U').charAt(0).toUpperCase()}
                    </span>
                    <span className="text-xs font-bold text-[#1a2029] max-w-[100px] truncate">
                      {customer.name || (customer.email || 'Pelanggan').charAt(0).toUpperCase()}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  </button>

                  {customerMenuOpen && (
                    <div className="absolute right-0 mt-2 w-[min(92vw,320px)] bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-50">
                      <div className="px-3.5 pt-1 pb-2 border-b border-slate-100">
                        <p className="text-xs font-extrabold text-[#1a2029] truncate">
                          {customer.name || (customer.email || 'Pelanggan').charAt(0).toUpperCase()}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">{customer.email}</p>
                      </div>

                      {customerView === 'edit' ? (
                        <form onSubmit={saveProfile} className="px-3.5 py-3 space-y-3">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setCustomerView('menu')}
                              aria-label="Kembali ke menu akun"
                              className="p-1 rounded-full text-slate-500 hover:bg-[#f2f4f7] cursor-pointer"
                            >
                              <ChevronLeft className="w-4 h-4" />
                            </button>
                            <span className="text-[11px] font-bold text-slate-500">Edit Profil</span>
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-1">
                              Nama tampilan
                            </label>
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => {
                                setEditName(e.target.value);
                                setProfileSaved(false);
                              }}
                              maxLength={50}
                              required
                              disabled={profileLoading}
                              placeholder="Contoh: Syafri"
                              className="w-full h-9 px-3 rounded-lg bg-[#f6f7f9] border border-slate-200 text-xs font-semibold focus:border-[#00a223] focus:bg-white focus:outline-none transition-colors disabled:text-slate-400"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-1">
                              Nomor telepon (opsional)
                            </label>
                            <input
                              type="tel"
                              value={editPhone}
                              onChange={(e) => {
                                setEditPhone(e.target.value);
                                setProfileSaved(false);
                              }}
                              maxLength={20}
                              disabled={profileLoading}
                              placeholder="08xxxxxxxxxx"
                              className="w-full h-9 px-3 rounded-lg bg-[#f6f7f9] border border-slate-200 text-xs font-semibold focus:border-[#00a223] focus:bg-white focus:outline-none transition-colors disabled:text-slate-400"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-1">
                              Email (tidak bisa diubah)
                            </label>
                            <p className="text-xs font-semibold text-slate-500 truncate">{customer.email}</p>
                          </div>

                          {profileLoading && (
                            <p className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Memuat profil...</span>
                            </p>
                          )}
                          {profileError && (
                            <p className="text-[11px] font-bold text-[#df2929] leading-snug">{profileError}</p>
                          )}
                          {profileSaved && (
                            <p className="text-[11px] font-bold text-[#006115] leading-snug">Profil tersimpan.</p>
                          )}

                          <button
                            type="submit"
                            disabled={profileSaving || profileLoading || !editName.trim()}
                            className="w-full h-9 rounded-full bg-[#00a223] hover:bg-[#006115] disabled:bg-slate-300 disabled:hover:bg-slate-300 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                          >
                            {profileSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                            <span>{profileSaving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
                          </button>
                        </form>
                      ) : (
                        <>
                      <button
                        type="button"
                        onClick={openEditProfile}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-[#1a2029] hover:bg-[#f2f4f7] cursor-pointer"
                      >
                        <UserCog className="w-4 h-4 text-slate-500" />
                        <span>Edit Profil</span>
                      </button>
                      <Link
                        to="/qris"
                        onClick={closeCustomerMenu}
                        className="flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-[#1a2029] hover:bg-[#f2f4f7]"
                      >
                        <ReceiptText className="w-4 h-4 text-slate-500" />
                        <span>Cek Pesanan & QRIS</span>
                      </Link>
                      <button
                        type="button"
                        onClick={handleSignOut}
                        disabled={signingOut}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-bold text-[#df2929] hover:bg-rose-50 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        {signingOut ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <LogOut className="w-4 h-4" />
                        )}
                        <span>{signingOut ? 'Keluar...' : 'Keluar'}</span>
                      </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <Link
                  to="/masuk"
                  className="inline-flex items-center px-3 py-1.5 rounded-full border-2 border-[#00a223] text-[#006115] hover:bg-[#e7f7ec] text-xs font-bold transition-colors whitespace-nowrap"
                >
                  Masuk
                </Link>
              )}

              <Link
                to="/admin"
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1a2029] hover:bg-slate-800 text-white text-xs font-bold transition-colors whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#00a223]" />
                <span>{t('pengelola')}</span>
              </Link>
            </div>
          </div>

          {/* Mobile Search Bar */}
          <form onSubmit={handleSearchSubmit} className="sm:hidden pb-2.5">
            <div className="relative w-full">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={quickCode}
                onChange={(e) => setQuickCode(e.target.value)}
                placeholder={t('searchPlaceholderMobile')}
                aria-label={t('searchPlaceholderMobile')}
                className="w-full h-9 pl-9 pr-14 rounded-full bg-[#f2f4f7] border border-slate-200 text-xs text-[#1a2029] placeholder:text-slate-400 focus:bg-white focus:border-[#00a223] focus:outline-none"
              />
              <button
                type="submit"
                className="absolute right-1 top-1/2 -translate-y-1/2 h-7 px-3 rounded-full bg-[#00a223] text-white text-[11px] font-bold"
              >
                Cek
              </button>
            </div>
          </form>

        </div>

        {/* TIER 2: Secondary Navigation Bar (full-width row) */}
        <div className="hidden md:block">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 relative flex items-end justify-between gap-4 pt-1">
            {/* Left Unified Gray Tab Block */}
            <nav
              aria-label="Navigasi Utama"
              className="inline-flex items-center bg-[#f2f4f7] rounded-t-xl border border-b-0 border-slate-200/80 divide-x divide-slate-300/80"
            >
              <button
                type="button"
                onClick={() => setCategoryOpen((prev) => !prev)}
                aria-expanded={categoryOpen}
                className={`flex items-center gap-2 px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer rounded-tl-xl ${
                  categoryOpen
                    ? 'bg-white text-[#00a223]'
                    : location.pathname === '/'
                    ? 'text-[#006115]'
                    : 'text-[#1a2029] hover:text-[#006115]'
                }`}
              >
                <LayoutGrid className={`w-4 h-4 ${categoryOpen ? 'text-[#00a223]' : 'text-slate-600'}`} />
                <span>{t('navKategori')}</span>
              </button>
              <Link
                to="/pesan"
                className={`flex items-center gap-2 px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                  location.pathname === '/pesan'
                    ? 'text-[#006115]'
                    : 'text-[#1a2029] hover:text-[#006115]'
                }`}
              >
                <CalendarDays className="w-4 h-4 text-slate-600" />
                <span>{t('navBooking')}</span>
              </Link>
              <Link
                to="/qris"
                className={`flex items-center gap-2 px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                  location.pathname === '/qris'
                    ? 'text-[#006115]'
                    : 'text-[#1a2029] hover:text-[#006115]'
                }`}
              >
                <ReceiptText className="w-4 h-4 text-slate-600" />
                <span>{t('navPesanan')}</span>
              </Link>
            </nav>

            <div className="flex items-center gap-12 pb-2 text-xs font-bold text-[#1a2029]">
              <Link
                to="/fasilitas"
                className="flex items-center gap-1.5 hover:text-[#006115] transition-colors whitespace-nowrap"
              >
                <Building2 className="w-4 h-4 text-slate-600" />
                <span>{t('navFasilitasTataTertib')}</span>
              </Link>
              <Link
                to="/bantuan"
                className="flex items-center gap-1.5 hover:text-[#006115] transition-colors whitespace-nowrap"
              >
                <HelpCircle className="w-4 h-4 text-slate-600" />
                <span>{t('navPusatBantuan')}</span>
              </Link>
            </div>

            {/* Kategori Dropdown (anchor di container tier-2, rata kiri dengan tab) */}
            {categoryOpen && (
        <div
          ref={categoryRef}
          role="dialog"
          aria-label="Kategori Layanan Lasdo Family Futsal"
          className="absolute top-full left-3 sm:left-6 lg:left-8 z-50 mt-3 w-[min(92vw,860px)] bg-white rounded-[24px] shadow-2xl border border-slate-200 p-4 sm:p-6"
        >
          <div
            className="grid grid-cols-1 md:grid-cols-12 gap-5"
          >
            {/* Left Column: 3 Vertical Service Category Cards */}
            <div className="md:col-span-4 space-y-3">
              <button
                type="button"
                onClick={() => setActiveCategoryTab('futsal')}
                className={`w-full text-left rounded-2xl p-3.5 transition-all cursor-pointer relative overflow-hidden ${
                  activeCategoryTab === 'futsal'
                    ? 'bg-[#e7f7ec] border-2 border-[#00a223]'
                    : 'bg-[#f2f4f7] border border-transparent hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="font-heading font-extrabold text-sm text-[#1a2029]">
                    Lapangan Futsal
                  </span>
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-white ${
                      activeCategoryTab === 'futsal' ? 'bg-[#00a223]' : 'bg-slate-600'
                    }`}
                  >
                    {activeCategoryTab === 'futsal' ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <img
                    src={venueCourtImg}
                    alt=""
                    className="w-12 h-12 rounded-xl object-cover border border-white shadow-xs"
                  />
                  <div className="text-[11px] text-slate-600 leading-snug">
                    Rumput sintetis indoor · Mulai <strong className="text-[#006115]">Rp 100rb/jam</strong>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveCategoryTab('serbaguna')}
                className={`w-full text-left rounded-2xl p-3.5 transition-all cursor-pointer relative overflow-hidden ${
                  activeCategoryTab === 'serbaguna'
                    ? 'bg-[#e7f7ec] border-2 border-[#00a223]'
                    : 'bg-[#f2f4f7] border border-transparent hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="font-heading font-extrabold text-sm text-[#1a2029]">
                    Gedung Serbaguna
                  </span>
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-white ${
                      activeCategoryTab === 'serbaguna' ? 'bg-[#00a223]' : 'bg-slate-600'
                    }`}
                  >
                    {activeCategoryTab === 'serbaguna' ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <img
                    src={hallImg}
                    alt=""
                    className="w-12 h-12 rounded-xl object-cover border border-white shadow-xs"
                  />
                  <div className="text-[11px] text-slate-600 leading-snug">
                    Acara &amp; gathering · <strong className="text-[#006115]">Rp 300rb/jam</strong>
                  </div>
                </div>
              </button>

              <div className="w-full rounded-2xl p-3.5 bg-[#f2f4f7] border border-transparent opacity-90">
                <div className="flex items-center justify-between mb-3">
                  <span className="font-heading font-extrabold text-sm text-[#1a2029]">
                    Paket Turnamen
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#df2929] text-white text-[10px] font-extrabold">
                    Segera Hadir
                  </span>
                </div>
                <div className="text-[11px] text-slate-500">
                  Sewa full-day liga komunitas &amp; papan skor digital.
                </div>
              </div>
            </div>

            {/* Right Column: 2-Col Grid + Lihat Semua */}
            <div className="md:col-span-8 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-heading font-extrabold text-base text-[#1a2029]">
                    {currentCategory.heading}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setCategoryOpen(false)}
                    aria-label="Tutup kategori"
                    className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-[#f2f4f7] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {currentCategory.items.map((item) => (
                    <Link
                      key={item.label}
                      to={item.to}
                      onClick={() => setCategoryOpen(false)}
                      className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-[#f2f4f7] transition-colors group"
                    >
                      <span className="w-9 h-9 rounded-full bg-[#006115] group-hover:bg-[#00a223] text-white font-heading font-extrabold text-xs flex items-center justify-center shrink-0 transition-colors">
                        {item.badge}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#1a2029] group-hover:text-[#006115] truncate">
                          {item.label}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{item.sub}</div>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>

              <Link
                to={`/pesan?service=${activeCategoryTab}`}
                onClick={() => setCategoryOpen(false)}
                className="block w-full py-2.5 rounded-full border border-slate-300 bg-white hover:border-[#00a223] hover:text-[#006115] text-center text-xs font-extrabold text-[#1a2029] transition-colors"
              >
                Lihat Semua Jadwal
              </Link>
            </div>
          </div>
              </div>
            )}
          </div>
        </div>
      </header>


      {/* TIER 3: Soft Pastel Mint Announcement Strip */}
      <div className="bg-[#e7f7ec] text-[#1a2029] text-[11px] sm:text-xs py-2 px-4 border-b border-[#c5ebd0]">
        <div className="max-w-7xl mx-auto flex items-center justify-center gap-2 text-center flex-wrap">
          <Megaphone className="w-3.5 h-3.5 text-[#df2929] shrink-0" />
          <span>
            {t('announce1')} <strong>{t('announce2')}</strong> · {t('announce3')}{' '}
            <strong>{t('announce4')}</strong>
          </span>
          <Link
            to="/pesan"
            className="font-extrabold text-[#2563eb] hover:underline whitespace-nowrap"
          >
            {t('bookNow')}
          </Link>
        </div>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navigasi Bawah Ponsel"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 shadow-[0_-2px_10px_rgba(26,32,41,0.06)] grid grid-cols-4 h-[64px]"
      >
        <Link
          to="/"
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
            location.pathname === '/' ? 'text-[#006115]' : 'text-slate-600'
          }`}
        >
          <Home className="w-4 h-4" />
          <span>{t('mobileSlot')}</span>
        </Link>
        <Link
          to="/pesan"
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
            location.pathname === '/pesan' ? 'text-[#006115]' : 'text-slate-600'
          }`}
        >
          <ClipboardCheck className="w-4 h-4" />
          <span>{t('mobilePesan')}</span>
        </Link>
        <Link
          to="/qris"
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
            location.pathname === '/qris' ? 'text-[#006115]' : 'text-slate-600'
          }`}
        >
          <QrCode className="w-4 h-4" />
          <span>{t('mobileQRIS')}</span>
        </Link>
        <Link
          to="/admin"
          className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-slate-600 hover:text-[#1a2029]"
        >
          <ShieldCheck className="w-4 h-4" />
          <span>{t('mobileAdmin')}</span>
        </Link>
      </nav>
    </>
  );
}
