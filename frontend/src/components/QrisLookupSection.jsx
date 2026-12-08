import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams, useLocation } from 'react-router-dom';
import {
  Search,
  Copy,
  Check,
  RefreshCw,
  AlertCircle,
  Clock,
  CheckCircle2,
  XCircle,
  Calendar,
  QrCode,
  ReceiptText,
  CalendarDays,
  Building2,
  ShieldCheck,
  History,
  Landmark,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { lookupBooking } from '../services/api';
import { BANK_TRANSFER_INFO, formatHour, formatRupiah } from '../utils/bookingHelpers';
import venueCourtImg from '../assets/images/venue_futsal_court_1795716184209.jpg';
import hallImg from '../assets/images/venue_multipurpose_hall_1795716184581.jpg';

function buildDeterministicQrMatrix(seedText) {
  const size = 21;
  const grid = Array.from({ length: size }, () => Array(size).fill(false));

  const drawFinder = (r0, c0) => {
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 7; c += 1) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isInner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = isBorder || isInner;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  for (let i = 8; i < size - 8; i += 1) {
    grid[6][i] = i % 2 === 0;
    grid[i][6] = i % 2 === 0;
  }

  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const inTopLeft = r < 8 && c < 8;
      const inTopRight = r < 8 && c >= size - 8;
      const inBottomLeft = r >= size - 8 && c < 8;
      const inCenterLogo = r >= 8 && r <= 12 && c >= 8 && c <= 12;
      if (inTopLeft || inTopRight || inBottomLeft || r === 6 || c === 6 || inCenterLogo) {
        continue;
      }
      hash ^= r * 31 + c * 17;
      hash = Math.imul(hash, 16777619);
      grid[r][c] = (hash >>> 0) % 10 < 5;
    }
  }

  return grid;
}

function readRecentBookingCodes() {
  try {
    const stored = JSON.parse(localStorage.getItem('lasdo_recent_bookings') || '[]');
    return Array.isArray(stored) ? stored.filter((c) => typeof c === 'string' && c.trim()) : [];
  } catch {
    return [];
  }
}

function isBankTransferMethod(method) {
  return String(method || '').toLowerCase().includes('transfer');
}

// Timeout pembayaran 10 menit (selaras backend services/paymentExpiry.js).
const PAYMENT_TIMEOUT_MINUTES = 10;

function getPaymentDeadlineMs(booking) {
  if (!booking) return null;
  const explicit = booking.payment_expires_at ? Date.parse(booking.payment_expires_at) : NaN;
  if (!Number.isNaN(explicit)) return explicit;
  const createdAt = booking.created_at ? Date.parse(booking.created_at) : NaN;
  if (!Number.isNaN(createdAt)) return createdAt + PAYMENT_TIMEOUT_MINUTES * 60 * 1000;
  return null;
}

function isPaymentTimedOut(booking, nowTs = Date.now()) {
  if (!booking) return false;
  if (booking.booking_status === 'Dibatalkan') return false;
  if (booking.payment_status !== 'Belum Bayar') return false;
  const deadline = getPaymentDeadlineMs(booking);
  return deadline !== null && nowTs >= deadline;
}

function formatPaymentCountdown(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export default function QrisLookupSection({ prefillCode }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [accountName, setAccountName] = useState('Lasdo Family Futsal');
  const [accountPhone, setAccountPhone] = useState('');
  const [myOrder, setMyOrder] = useState(null);
  const [myOrderLoading, setMyOrderLoading] = useState(false);
  const [recentCodes, setRecentCodes] = useState(() => readRecentBookingCodes());
  const [nowTs, setNowTs] = useState(() => Date.now());
  const { pathname } = useLocation();
  const [mobilePage, setMobilePage] = useState(1);
  const [mobilePaymentSheetOpen, setMobilePaymentSheetOpen] = useState(false);

  useEffect(() => {
    if (pathname !== '/qris') {
      setMobilePaymentSheetOpen(false);
    }
  }, [pathname]);

  useEffect(() => {
    const id = setInterval(() => setNowTs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const syncRecent = () => setRecentCodes(readRecentBookingCodes());
    window.addEventListener('lasdo:booking-updated', syncRecent);
    window.addEventListener('storage', syncRecent);
    return () => {
      window.removeEventListener('lasdo:booking-updated', syncRecent);
      window.removeEventListener('storage', syncRecent);
    };
  }, []);

  useEffect(() => {
    const syncAccount = () => {
      try {
        const cached = JSON.parse(localStorage.getItem('lasdo_customer') || 'null');
        const name = cached && typeof cached.name === 'string' ? cached.name.trim() : '';
        const phone = cached && typeof cached.phone === 'string' ? cached.phone.trim() : '';
        setAccountName(name || 'Lasdo Family Futsal');
        setAccountPhone(phone);
      } catch {
        setAccountName('Lasdo Family Futsal');
        setAccountPhone('');
      }
    };
    syncAccount();
    window.addEventListener('lasdo:customer-updated', syncAccount);
    window.addEventListener('storage', syncAccount);
    return () => {
      window.removeEventListener('lasdo:customer-updated', syncAccount);
      window.removeEventListener('storage', syncAccount);
    };
  }, []);

  // Auto-cari pesanan milik akun yang sedang login (via nomor WhatsApp tersimpan).
  useEffect(() => {
    if (!accountPhone) {
      setMyOrder(null);
      return;
    }
    let cancelled = false;
    setMyOrderLoading(true);
    lookupBooking(accountPhone)
      .then((data) => {
        if (cancelled) return;
        setMyOrder(data && data.booking_code ? data : null);
      })
      .catch(() => {
        if (!cancelled) setMyOrder(null);
      })
      .finally(() => {
        if (!cancelled) setMyOrderLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [accountPhone]);
  const urlQuery = searchParams.get('q') || '';

  const [query, setQuery] = useState(urlQuery || prefillCode || '');
  const [orders, setOrders] = useState([]);
  const [selectedOrderCode, setSelectedOrderCode] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [copiedCode, setCopiedCode] = useState(null);

  const [statusTab, setStatusTab] = useState('semua');
  const [serviceFilter, setServiceFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');

  const loadByQuery = async (searchQ, updateUrl = false) => {
    const clean = (searchQ || '').trim();
    if (!clean) return;
    if (updateUrl) {
      setSearchParams({ q: clean }, { replace: true });
    }
    setIsLoading(true);
    setError(null);
    try {
      const data = await lookupBooking(clean);
      const list = Array.isArray(data.matches) && data.matches.length > 0 ? data.matches : [data];
      setOrders(list);
      setSelectedOrderCode(list[0].booking_code);
    } catch (err) {
      setError(err.message || 'Pesanan tidak ditemukan.');
      setOrders([]);
      setSelectedOrderCode(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (urlQuery) {
      setQuery(urlQuery);
      loadByQuery(urlQuery, false);
      return;
    }

    // Hanya pesanan milik user di browser ini — tanpa kode contoh publik.
    let cancelled = false;
    const localCodes = readRecentBookingCodes().slice(0, 6);
    if (localCodes.length === 0) {
      setOrders([]);
      setSelectedOrderCode(null);
      setIsLoading(false);
      return () => {
        cancelled = true;
      };
    }

    (async () => {
      setIsLoading(true);
      setError(null);
      const results = await Promise.allSettled(localCodes.map((c) => lookupBooking(c)));
      if (cancelled) return;
      const loaded = [];
      const seen = new Set();
      for (const r of results) {
        if (r.status === 'fulfilled' && r.value && !seen.has(r.value.booking_code)) {
          seen.add(r.value.booking_code);
          loaded.push(r.value);
        }
      }
      setOrders(loaded);
      if (loaded.length > 0) {
        setSelectedOrderCode(loaded[0].booking_code);
      }
      setIsLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [urlQuery]);

  const filteredOrders = useMemo(() => {
    return orders.filter((ord) => {
      if (statusTab === 'belum_bayar' && ord.payment_status !== 'Belum Bayar') return false;
      if (statusTab === 'lunas' && ord.payment_status !== 'Lunas') return false;
      if (serviceFilter && ord.service_type !== serviceFilter) return false;
      if (dateFilter && ord.date !== dateFilter) return false;
      return true;
    });
  }, [orders, statusTab, serviceFilter, dateFilter]);

  const activeOrder =
    filteredOrders.find((o) => o.booking_code === selectedOrderCode) || filteredOrders[0] || null;

  const qrMatrix = useMemo(
    () => buildDeterministicQrMatrix(activeOrder?.booking_code || 'lasdo-default'),
    [activeOrder?.booking_code]
  );

  const copyCode = (code) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const unpaidCount = orders.filter((o) => o.payment_status === 'Belum Bayar').length;
  const paidCount = orders.filter((o) => o.payment_status === 'Lunas').length;

  // Countdown timeout pembayaran 10 menit (backend menandai Dibatalkan setelah lewat).
  const myOrderDeadline = myOrder ? getPaymentDeadlineMs(myOrder) : null;
  const myTimedOut = isPaymentTimedOut(myOrder, nowTs);
  const myCountdown =
    myOrder &&
    myOrderDeadline !== null &&
    !myTimedOut &&
    myOrder.payment_status === 'Belum Bayar'
      ? formatPaymentCountdown(myOrderDeadline - nowTs)
      : null;

  const activeOrderDeadline = activeOrder ? getPaymentDeadlineMs(activeOrder) : null;
  const activeTimedOut = isPaymentTimedOut(activeOrder, nowTs);
  // Pesanan hangus juga tampil sebagai kedaluwarsa setelah backend menandai
  // 'Dibatalkan' (sweep 10 menit) — belum bayar + status batal = slot bebas.
  const activePaymentExpired =
    activeTimedOut ||
    (activeOrder &&
      activeOrder.payment_status === 'Belum Bayar' &&
      activeOrder.booking_status === 'Dibatalkan');
  const activeRemainingMs =
    activeOrder && activeOrderDeadline !== null && activeOrder.payment_status === 'Belum Bayar' && !activeTimedOut
      ? activeOrderDeadline - nowTs
      : null;
  const activeCountdown =
    activeOrder &&
    activeOrderDeadline !== null &&
    !activeTimedOut &&
    activeOrder.payment_status === 'Belum Bayar'
      ? formatPaymentCountdown(activeOrderDeadline - nowTs)
      : null;

  return (
    <section id="qris" className="py-4 sm:py-8 bg-white min-h-[70vh]">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
          {/* LEFT SIDEBAR (Desktop only — disembunyikan di mobile agar halaman Pesanan bersih) */}
          <aside className="hidden lg:block lg:col-span-4 space-y-4">
            <div className="bg-white rounded-[20px] border border-slate-200/90 shadow-xs overflow-hidden">
              <div className="p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-full bg-[#e7f7ec] border border-[#bfe3c9] text-[#006115] font-heading font-extrabold text-base flex items-center justify-center shrink-0">
                                          {accountName === 'Lasdo Family Futsal'
                                            ? 'LF'
                                            : accountName.split(/\s+/).map((w) => w.charAt(0)).slice(0, 2).join('').toUpperCase() || 'LF'}
                                        </div>
                                        <div className="min-w-0">
                                          <div className="font-heading font-extrabold text-sm text-[#1a2029] truncate">
                                            {accountName}
                                          </div>
                                          <div className="text-[11px] text-slate-500 truncate">
                                            {accountName === 'Lasdo Family Futsal'
                                              ? 'Pelacakan & QRIS Resmi'
                                              : 'Akun pelanggan · Pelacakan & QRIS'}
                                          </div>
                                        </div>
                  </div>
                  <Link
                    to="/pesan"
                    className="px-3.5 py-1.5 rounded-full border border-slate-300 text-xs font-bold text-[#1a2029] hover:border-[#00a223] hover:text-[#006115] transition-colors shrink-0"
                  >
                    Booking
                  </Link>
                </div>

                {accountPhone ? (
                  <button
                    type="button"
                    onClick={() => loadByQuery(accountPhone, true)}
                    className="w-full text-left rounded-xl bg-[#e7f7ec]/60 border border-[#bfe3c9] px-3 py-2.5 hover:bg-[#e7f7ec] transition-colors cursor-pointer"
                  >
                    <span className="text-[11px] text-slate-500 block">Pesanan aktif kamu</span>
                    {myOrderLoading ? (
                      <span className="text-xs font-bold text-slate-500">Mencari pesanan…</span>
                    ) : myOrder ? (
                      <>
                        <span className="text-xs font-extrabold text-[#1a2029] font-mono block truncate">
                          {myOrder.booking_code}
                        </span>
                        <span className="text-[11px] text-slate-500 block truncate">
                          {myOrder.date} • {formatHour(myOrder.start_hour)} – {formatHour(myOrder.end_hour)}
                        </span>
                        <span
                          className={`text-[11px] font-bold ${
                            myOrder.payment_status === 'Lunas'
                              ? 'text-[#006115]'
                              : myTimedOut
                              ? 'text-red-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {myOrder.payment_status === 'Lunas'
                            ? myOrder.payment_status
                            : myTimedOut
                            ? 'Kedaluwarsa — slot jam bebas'
                            : `Sisa ${myCountdown}`}
                        </span>
                      </>
                    ) : (
                      <span className="text-xs font-bold text-slate-500">
                        Belum ada pesanan — klik untuk cari
                      </span>
                    )}
                  </button>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl bg-[#f2f4f7] px-3 py-2.5">
                      <span className="text-[11px] text-slate-500 block">Jam Buka</span>
                      <span className="text-xs font-extrabold text-[#1a2029] tabular-nums">
                        06:00 – 24:00
                      </span>
                    </div>
                    <div className="rounded-xl bg-[#f2f4f7] px-3 py-2.5">
                      <span className="text-[11px] text-slate-500 block">QRIS NMID</span>
                      <span className="text-xs font-extrabold text-[#1a2029] font-mono truncate block">
                        ID102026110015099
                      </span>
                    </div>
                  </div>
                )}

                {(accountPhone || recentCodes.length > 0) && (
                  <div className="rounded-2xl border border-slate-200 p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#1a2029] text-white text-[11px] font-bold">
                      <History className="w-3 h-3 text-[#00a223]" />
                      <span>Cek Cepat</span>
                    </span>
                    <Link
                      to="/pesan"
                      className="text-[11px] font-bold text-[#006115] hover:underline"
                    >
                      Buat Pesanan Baru →
                    </Link>
                  </div>

                  <div className="text-[11px] text-slate-500">
                    Pesanan terakhir yang dibuat di perangkat ini:
                  </div>

                  {recentCodes.length === 0 ? (
                    <div className="rounded-xl bg-[#f2f4f7] px-3 py-2.5 text-[11px] text-slate-500 leading-relaxed">
                      Ups, belum ada riwayat pesanan terakhir :( {' '}
                      <Link to="/pesan" className="font-bold text-[#006115] hover:underline">
                        Bisa pesan di sini
                      </Link>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {recentCodes.slice(0, 6).map((code) => (
                        <button
                          key={code}
                          type="button"
                          onClick={() => {
                            setQuery(code);
                            loadByQuery(code, true);
                          }}
                          className={`px-2.5 py-1 rounded-full font-mono text-[11px] font-bold border transition-colors cursor-pointer ${
                            selectedOrderCode === code
                              ? 'bg-[#e7f7ec] border-[#00a223] text-[#006115]'
                              : 'bg-[#f2f4f7] border-slate-200 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {code}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                )}
              </div>

              <nav aria-label="Menu Pesanan" className="hidden lg:block border-t border-slate-200 py-2">
                <Link
                  to="/qris"
                  className="relative flex items-center gap-3 px-5 py-2.5 text-xs font-extrabold text-[#006115] bg-[#e7f7ec]/50"
                >
                  <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r bg-[#00a223]" />
                  <ReceiptText className="w-4 h-4 text-[#00a223]" />
                  <span>Pesanan &amp; QRIS</span>
                </Link>
                <Link
                  to="/pesan"
                  className="flex items-center gap-3 px-5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-[#f2f4f7]"
                >
                  <CalendarDays className="w-4 h-4 text-slate-500" />
                  <span>Jadwal &amp; Form Pemesanan</span>
                </Link>
                <Link
                  to="/fasilitas"
                  className="flex items-center gap-3 px-5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-[#f2f4f7]"
                >
                  <Building2 className="w-4 h-4 text-slate-500" />
                  <span>Fasilitas &amp; Tata Tertib</span>
                </Link>
                <div className="my-1.5 border-t border-slate-100" />
                <Link
                  to="/admin"
                  className="flex items-center gap-3 px-5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-[#f2f4f7]"
                >
                  <ShieldCheck className="w-4 h-4 text-slate-500" />
                  <span>Portal Pengelola</span>
                </Link>
              </nav>
            </div>
          </aside>

          {/* RIGHT MAIN PANEL */}
          <div className="lg:col-span-8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="font-heading text-2xl font-extrabold text-[#1a2029] tracking-tight">
                Pesanan
              </h1>
              {activeOrder && (
                <button
                  type="button"
                  onClick={() => loadByQuery(query || activeOrder.booking_code, false)}
                  disabled={isLoading}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#f2f4f7] border border-slate-200 text-xs font-bold text-[#1a2029] hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                  <span>Perbarui Status</span>
                </button>
              )}
            </div>

            <div className="rounded-2xl bg-[#e7f7ec] border border-[#c5ebd0] px-4 py-3 flex items-center gap-3 text-xs sm:text-sm text-[#1a2029]">
              <span className="w-5 h-5 rounded-full bg-[#00a223] text-white font-extrabold text-xs flex items-center justify-center shrink-0">
                !
              </span>
              <span>
                Tidak dapat menemukan pesanan? Masukkan kode booking pesanan kamu atau nomor WhatsApp pemesan.
              </span>
            </div>

            {/* Filter Controls Row */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  loadByQuery(query, true);
                }}
                className="sm:col-span-6 flex items-center gap-2"
              >
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="qris-lookup-input"
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Kode Booking / Nomor WhatsApp"
                    aria-label="Kode Booking atau Nomor WhatsApp"
                    className="w-full h-10 bg-white border border-slate-200 rounded-xl pl-10 pr-3 text-xs sm:text-sm text-[#1a2029] placeholder:text-slate-400 focus:border-[#00a223] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="h-10 px-4 rounded-xl bg-[#00a223] hover:bg-[#006115] text-white text-xs font-bold shrink-0 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isLoading ? '...' : 'Cari'}
                </button>
              </form>

              <div className="sm:col-span-3">
                <select
                  aria-label="Filter Kategori Layanan"
                  value={serviceFilter}
                  onChange={(e) => setServiceFilter(e.target.value)}
                  className="w-full h-10 bg-white border border-slate-200 rounded-xl px-3 text-xs font-semibold text-[#1a2029] focus:border-[#00a223] focus:outline-none"
                >
                  <option value="">Kategori: Semua</option>
                  <option value="futsal">Lapangan Futsal</option>
                  <option value="serbaguna">Gedung Serbaguna</option>
                </select>
              </div>

              <div className="sm:col-span-3 relative">
                <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  aria-label="Filter Tanggal Pesanan"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="w-full h-10 bg-white border border-slate-200 rounded-xl pl-8 pr-2 text-xs font-semibold text-[#1a2029] focus:border-[#00a223] focus:outline-none"
                />
              </div>
            </div>

            {/* Status Tabs */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setStatusTab('semua')}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                  statusTab === 'semua'
                    ? 'bg-[#e7f7ec] border-[#00a223] text-[#006115]'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-[#f2f4f7]'
                }`}
              >
                <span>Semua</span>
                <span
                  className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-extrabold flex items-center justify-center ${
                    statusTab === 'semua' ? 'bg-[#df2929] text-white' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {orders.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setStatusTab('belum_bayar')}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                  statusTab === 'belum_bayar'
                    ? 'bg-[#e7f7ec] border-[#00a223] text-[#006115]'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-[#f2f4f7]'
                }`}
              >
                <span>Belum Bayar</span>
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold flex items-center justify-center">
                  {unpaidCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setStatusTab('lunas')}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                  statusTab === 'lunas'
                    ? 'bg-[#e7f7ec] border-[#00a223] text-[#006115]'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-[#f2f4f7]'
                }`}
              >
                <span>Lunas</span>
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-slate-200 text-slate-700 text-[10px] font-extrabold flex items-center justify-center">
                  {paidCount}
                </span>
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs sm:text-sm flex items-center gap-3"
              >
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {filteredOrders.length === 0 && !isLoading && !error ? (
              <div className="bg-[#f2f4f7] rounded-2xl border border-slate-200 p-8 text-center space-y-1">
                {orders.length === 0 ? (
                  <>
                    <p className="text-sm font-bold text-[#1a2029]">
                      Ups, belum ada riwayat pesanan terakhir :(
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      <Link to="/pesan" className="font-bold text-[#006115] hover:underline">
                        Bisa pesan di sini
                      </Link>
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-bold text-[#1a2029]">Tidak ada pesanan pada filter ini.</p>
                    <p className="text-xs text-slate-500 mt-1">
                      Coba reset filter status/tanggal atau masukkan kode booking lain.
                    </p>
                  </>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
                <div className="xl:col-span-7 space-y-3.5">
                  {activeOrder && (() => {
                    const isCancelledOrder = activeOrder.booking_status === 'Dibatalkan';
                    const isTransfer = isBankTransferMethod(activeOrder.payment_method);
                    return (
                      <div
                        className={`xl:hidden rounded-2xl border p-3 flex items-center justify-between gap-3 ${
                          isCancelledOrder
                            ? 'bg-slate-100 border-slate-200'
                            : 'bg-[#e7f7ec]/70 border-[#bfe3c9]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div
                            className={`text-[11px] font-semibold ${
                              isCancelledOrder ? 'text-slate-500' : 'text-[#006115]'
                            }`}
                          >
                            {isCancelledOrder
                              ? 'Pesanan Dibatalkan'
                              : isTransfer
                              ? 'Transfer Terpilih'
                              : 'QRIS Terpilih'}
                          </div>
                          <div className="font-mono font-extrabold text-xs text-[#1a2029] truncate">
                            {activeOrder.booking_code} · {formatRupiah(activeOrder.total_price)}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isCancelledOrder}
                          onClick={() => !isCancelledOrder && setMobilePaymentSheetOpen(true)}
                          className={`px-3.5 py-2 rounded-full text-xs font-extrabold shrink-0 ${
                            isCancelledOrder
                              ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                              : 'bg-[#006115] text-white cursor-pointer'
                          }`}
                        >
                          {isCancelledOrder
                            ? 'Nonaktif'
                            : isTransfer
                            ? 'Bayar Transfer'
                            : 'Buka QRIS'}
                        </button>
                      </div>
                    );
                  })()}

                  {(() => {
                    const MOBILE_PAGE_SIZE = 4;
                    const totalMobilePages = Math.max(1, Math.ceil(filteredOrders.length / MOBILE_PAGE_SIZE));
                    const safeMobilePage = Math.min(mobilePage, totalMobilePages);
                    const mobileOrders = filteredOrders.slice(
                      (safeMobilePage - 1) * MOBILE_PAGE_SIZE,
                      safeMobilePage * MOBILE_PAGE_SIZE
                    );

                    const renderOrderCard = (ord) => {
                      const isSelected = activeOrder?.booking_code === ord.booking_code;
                      const isPaid = ord.payment_status === 'Lunas';
                      const isCancelled = ord.booking_status === 'Dibatalkan';
                      const isSerbaguna = ord.service_type === 'serbaguna';
                      const isBankTransfer = isBankTransferMethod(ord.payment_method);

                      const handleSelectOrder = () => {
                        setSelectedOrderCode(ord.booking_code);
                        if (typeof window !== 'undefined' && window.innerWidth < 1280) {
                          setMobilePaymentSheetOpen(true);
                        }
                      };

                      return (
                        <div
                          key={ord.booking_code}
                          onClick={handleSelectOrder}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleSelectOrder();
                            }
                          }}
                          className={`rounded-2xl overflow-hidden bg-white transition-all cursor-pointer ${
                            isSelected
                              ? 'border-2 border-[#00a223] shadow-md'
                              : 'border border-slate-200 shadow-xs hover:border-slate-300'
                          }`}
                        >
                        <div className="bg-[#006115] text-white px-4 py-2 flex items-center justify-between text-xs font-bold">
                          <span>{isSerbaguna ? 'Gedung Serbaguna' : 'Lapangan Futsal'}</span>
                          <span className="tabular-nums text-emerald-100">
                            {ord.date} • {formatHour(ord.start_hour)} – {formatHour(ord.end_hour)}
                          </span>
                        </div>

                        <div className="p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-dashed border-slate-200">
                            <div className="flex items-center gap-2 text-xs font-bold text-[#1a2029]">
                              <span className="w-6 h-6 rounded-full bg-[#f2f4f7] border border-slate-200 flex items-center justify-center text-[10px] font-extrabold text-[#006115]">
                                {ord.customer_name?.slice(0, 2).toUpperCase()}
                              </span>
                              <span>{ord.customer_name}</span>
                              <span className="text-slate-400 font-normal tabular-nums">
                                ({ord.phone_number})
                              </span>
                            </div>

                            <span
                              className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${
                                isCancelled
                                  ? 'bg-red-50 border-red-200 text-red-700'
                                  : isPaid
                                  ? 'bg-[#e7f7ec] border-[#00a223] text-[#006115]'
                                  : 'bg-amber-50 border-amber-300 text-amber-800'
                              }`}
                            >
                              {isCancelled ? 'Dibatalkan' : `${ord.booking_status} · ${ord.payment_status}`}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <img
                                src={isSerbaguna ? hallImg : venueCourtImg}
                                alt=""
                                className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono font-extrabold text-sm text-[#1a2029]">
                                    {ord.booking_code}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      copyCode(ord.booking_code);
                                    }}
                                    aria-label="Salin kode booking"
                                    className="p-1 rounded text-slate-400 hover:text-[#006115] hover:bg-[#f2f4f7] cursor-pointer"
                                  >
                                    {copiedCode === ord.booking_code ? (
                                      <Check className="w-3.5 h-3.5 text-[#00a223]" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {ord.duration} jam · {formatRupiah(ord.locked_price_per_hour)}/jam
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <div className="font-heading font-extrabold text-sm sm:text-base text-[#1a2029] tabular-nums">
                                {formatRupiah(ord.total_price)}
                              </div>
                              <div className="text-[10px] text-slate-500">Tarif terkunci</div>
                            </div>
                          </div>

                          <div className="pt-2.5 border-t border-dashed border-slate-200 flex items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-600 truncate">
                              {ord.event_notes
                                ? `Catatan: ${ord.event_notes}`
                                : isBankTransfer
                                ? `Pembayaran via Transfer Bank (${BANK_TRANSFER_INFO.bankName})`
                                : 'Pembayaran via QRIS Resmi Arena'}
                            </span>
                            <span className="px-3 py-1 rounded-full bg-[#00a223] text-white text-[11px] font-bold shrink-0 inline-flex items-center gap-1">
                              {isBankTransfer ? <Landmark className="w-3 h-3" /> : <QrCode className="w-3 h-3" />}
                              <span>
                                {isBankTransfer
                                  ? isSelected
                                    ? 'Transfer Aktif'
                                    : 'Lihat Transfer'
                                  : isSelected
                                  ? 'QRIS Aktif'
                                  : 'Lihat QRIS'}
                              </span>
                            </span>
                          </div>
                        </div>
                        </div>
                      );
                    };

                    return (
                      <>
                        {/* Mobile: paginated 4 cards per page */}
                        <div className="xl:hidden space-y-3">
                          {mobileOrders.map(renderOrderCard)}

                          {totalMobilePages > 1 && (
                            <div className="flex items-center justify-between gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => setMobilePage(Math.max(1, safeMobilePage - 1))}
                                disabled={safeMobilePage <= 1}
                                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-white border border-slate-200 text-xs font-bold text-[#1a2029] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                              >
                                <ChevronLeft className="w-3.5 h-3.5" />
                                <span>Sebelumnya</span>
                              </button>

                              <span className="text-xs font-extrabold text-slate-600 tabular-nums">
                                {safeMobilePage} / {totalMobilePages}
                              </span>

                              <button
                                type="button"
                                onClick={() => setMobilePage(Math.min(totalMobilePages, safeMobilePage + 1))}
                                disabled={safeMobilePage >= totalMobilePages}
                                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-white border border-slate-200 text-xs font-bold text-[#1a2029] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                              >
                                <span>Berikutnya</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Desktop: full list untouched */}
                        <div className="hidden xl:block space-y-3.5">
                          {filteredOrders.map(renderOrderCard)}
                        </div>
                      </>
                    );
                  })()}
                </div>

                {activeOrder && (() => {
                  const paymentBody = (
                    <>
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <span className="font-heading font-extrabold text-[#1a2029] text-sm">
                        {isBankTransferMethod(activeOrder.payment_method)
                          ? 'Transfer Pembayaran'
                          : 'QRIS Pembayaran'}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        {activeOrder.booking_code}
                      </span>
                    </div>

                    {activeOrder.booking_status === 'Dibatalkan' ? (
                      <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2 text-left">
                        <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                        <span>Pesanan dibatalkan. Hubungi pengelola untuk jadwal ulang.</span>
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 rounded-xl bg-[#f2f4f7] border border-slate-200 divide-x divide-slate-200 overflow-hidden text-[11px] text-left">
                        <div className="p-2 bg-[#e7f7ec]/70">
                          <span className="font-bold text-[#006115] block">1. Dibuat</span>
                          <span className="text-slate-600">Terkunci</span>
                        </div>
                        <div
                          className={`p-2 ${
                            activeOrder.payment_status === 'Lunas' ? 'bg-[#e7f7ec]/70' : 'bg-amber-50'
                          }`}
                        >
                          <span
                            className={`font-bold block ${
                              activeOrder.payment_status === 'Lunas' ? 'text-[#006115]' : 'text-amber-800'
                            }`}
                          >
                            {isBankTransferMethod(activeOrder.payment_method) ? '2. Transfer' : '2. QRIS'}
                          </span>
                          <span className="text-slate-600">{activeOrder.payment_status}</span>
                          {activeCountdown && (
                            <span className="text-amber-700 font-bold tabular-nums block">
                              Bayar dalam {activeCountdown}
                            </span>
                          )}
                          {activeTimedOut && (
                            <span className="text-red-700 font-bold block">Waktu bayar habis</span>
                          )}
                        </div>
                        <div
                          className={`p-2 ${
                            activeOrder.booking_status === 'Dikonfirmasi' ||
                            activeOrder.booking_status === 'Selesai'
                              ? 'bg-[#e7f7ec]/70'
                              : 'bg-white'
                          }`}
                        >
                          <span className="font-bold text-[#1a2029] block">3. Status</span>
                          <span className="text-slate-600 truncate block">{activeOrder.booking_status}</span>
                        </div>
                      </div>
                    )}

                    {isBankTransferMethod(activeOrder.payment_method) ? (
                      <div className="py-1 space-y-3 text-left">
                        <div className="rounded-xl bg-[#f2f4f7] border border-slate-200 p-4 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs text-slate-500">Bank Tujuan</span>
                            <span className="text-xs font-extrabold text-[#1a2029]">
                              Bank {BANK_TRANSFER_INFO.bankName}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-xs text-slate-500">Atas Nama</span>
                            <span className="text-xs font-bold text-[#1a2029]">
                              {BANK_TRANSFER_INFO.accountHolder}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200">
                            <span className="text-xs text-slate-500">No. Rekening</span>
                            <button
                              type="button"
                              onClick={() => copyCode(BANK_TRANSFER_INFO.accountNumber)}
                              className="inline-flex items-center gap-1.5 font-mono text-sm font-extrabold text-[#006115] hover:underline cursor-pointer"
                            >
                              <span>{BANK_TRANSFER_INFO.accountNumber}</span>
                              {copiedCode === BANK_TRANSFER_INFO.accountNumber ? (
                                <Check className="w-3.5 h-3.5 text-[#00a223]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs text-slate-500">No. Virtual Account</span>
                            <button
                              type="button"
                              onClick={() =>
                                copyCode(activeOrder.virtual_account_number || BANK_TRANSFER_INFO.virtualAccount)
                              }
                              className="inline-flex items-center gap-1.5 font-mono text-xs font-extrabold text-[#1a2029] hover:text-[#006115] cursor-pointer"
                            >
                              <span>
                                {activeOrder.virtual_account_number || BANK_TRANSFER_INFO.virtualAccount}
                              </span>
                              {copiedCode ===
                              (activeOrder.virtual_account_number || BANK_TRANSFER_INFO.virtualAccount) ? (
                                <Check className="w-3.5 h-3.5 text-[#00a223]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>

                        <div className="text-center">
                          <div className="text-xs text-slate-600 tabular-nums">
                            Total: <strong className="text-[#006115]">{formatRupiah(activeOrder.total_price)}</strong>
                          </div>
                          <div className="mt-1 inline-flex items-center gap-1 text-xs font-bold">
                            {activeOrder.payment_status === 'Lunas' ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#00a223]" />
                                <span className="text-[#006115]">Pembayaran Lunas</span>
                              </>
                            ) : (
                              <>
                                <Clock className="w-3.5 h-3.5 text-amber-600" />
                                <span className="text-amber-700">
                                  {activeTimedOut ? 'Waktu bayar habis' : 'Menunggu Transfer Bank'}
                                  {activeCountdown ? ` • ${activeCountdown}` : ''}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    ) : activePaymentExpired ? (
                      <div className="py-1">
                        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-left space-y-3">
                          <div className="flex items-center gap-2 text-red-800 font-bold text-sm">
                            <XCircle className="w-5 h-5 text-red-600 shrink-0" />
                            <span>Waktu Pembayaran Habis</span>
                          </div>
                          <p className="text-xs text-red-800 leading-relaxed">
                            Batas pembayaran 10 menit untuk pesanan{' '}
                            <strong className="font-mono">{activeOrder.booking_code}</strong> sudah
                            terlampaui. Pesanan otomatis dibatalkan dan slot jam{' '}
                            {formatHour(activeOrder.start_hour)} – {formatHour(activeOrder.end_hour)}{' '}
                            pada {activeOrder.date} dibuka kembali untuk pelanggan lain.
                          </p>
                          <div className="text-xs text-red-700">
                            Total pesanan: <strong>{formatRupiah(activeOrder.total_price)}</strong>{' '}
                            — tidak ada biaya yang terpotong karena pembayaran belum dilakukan.
                          </div>
                          <Link
                            to="/pesan"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#00a223] hover:bg-[#006115] text-white text-xs font-bold transition-colors"
                          >
                            <CalendarDays className="w-3.5 h-3.5" />
                            <span>Buat Pesanan Baru →</span>
                          </Link>
                        </div>
                      </div>
                    ) : (
                      <div className="py-1">
                        {activeRemainingMs !== null && activeRemainingMs <= 120000 && (
                          <div className="mb-3 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold flex items-center gap-2 text-left">
                            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                            <span>
                              Sisa waktu {activeCountdown} — selesaikan pembayaran sekarang, slot
                              otomatis bebas setelah batas 10 menit.
                            </span>
                          </div>
                        )}
                        <div className="inline-block p-2.5 bg-white border border-slate-200 rounded-xl">
                          <svg
                            className="w-36 h-36 mx-auto"
                            viewBox="0 0 210 210"
                            fill="none"
                            xmlns="http://www.w3.org/2000/svg"
                            role="img"
                            aria-label={`Kode QRIS pembayaran untuk ${activeOrder.booking_code}`}
                          >
                            <rect width="210" height="210" fill="#ffffff" />
                            {qrMatrix.map((row, r) =>
                              row.map((filled, c) =>
                                filled ? (
                                  <rect
                                    key={`${r}-${c}`}
                                    x={c * 10}
                                    y={r * 10}
                                    width="9.5"
                                    height="9.5"
                                    fill="#1a2029"
                                    rx="1"
                                  />
                                ) : null
                              )
                            )}
                            <rect
                              x="82"
                              y="82"
                              width="46"
                              height="46"
                              rx="6"
                              fill="#ffffff"
                              stroke="#e4e4e7"
                              strokeWidth="2"
                            />
                            <text
                              x="105"
                              y="109"
                              fontFamily="Bricolage Grotesque, Plus Jakarta Sans, sans-serif"
                              fontSize="13"
                              fontWeight="800"
                              fill="#006115"
                              textAnchor="middle"
                            >
                              LFF
                            </text>
                          </svg>
                        </div>

                        <div className="mt-2.5 text-sm font-extrabold text-[#1a2029]">
                          Lasdo Family Futsal
                        </div>
                        <div className="text-xs text-slate-600 tabular-nums mt-0.5">
                          Total: <strong className="text-[#006115]">{formatRupiah(activeOrder.total_price)}</strong>
                        </div>
                        <div className="mt-1 inline-flex items-center gap-1 text-xs font-bold">
                          {activeOrder.payment_status === 'Lunas' ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#00a223]" />
                              <span className="text-[#006115]">Pembayaran Lunas</span>
                            </>
                          ) : (
                            <>
                              <Clock className="w-3.5 h-3.5 text-amber-600" />
                              <span className="text-amber-700">
                                {activeTimedOut ? 'Waktu bayar habis' : 'Menunggu Pembayaran'}
                                {activeCountdown ? ` • ${activeCountdown}` : ''}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    )}

                    <p className="text-[11px] text-slate-500 pt-2 border-t border-dashed border-slate-200">
                      {isBankTransferMethod(activeOrder.payment_method)
                        ? 'Cantumkan kode booking di berita transfer agar verifikasi pengelola lebih cepat.'
                        : 'Mendukung BCA, Mandiri, BRI, BNI, GoPay, OVO, Dana & ShopeePay.'}
                    </p>
                    </>
                  );

                  return (
                    <>
                      {/* Desktop: original sticky right panel untouched */}
                      <div className="hidden xl:block xl:col-span-5 bg-white p-5 rounded-2xl border-2 border-[#00a223] shadow-sm text-center space-y-4 sticky top-24">
                        {paymentBody}
                      </div>

                      {/* Mobile: Bottom-Sheet Popup via Portal z-[60] */}
                      {mobilePaymentSheetOpen &&
                        typeof document !== 'undefined' &&
                        createPortal(
                          <div
                            className="xl:hidden fixed inset-0 z-[60] bg-black/55 backdrop-blur-[1px] flex items-end pt-16"
                            role="dialog"
                            aria-modal="true"
                            aria-label="Detail Pembayaran Pesanan"
                            onClick={() => setMobilePaymentSheetOpen(false)}
                          >
                            <div
                              className="w-full bg-white rounded-t-3xl max-h-[76dvh] flex flex-col overflow-hidden shadow-2xl"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="pt-2.5 pb-1 flex justify-center">
                                <span className="w-10 h-1 rounded-full bg-slate-300" />
                              </div>
                              <div className="px-4 py-2 border-b border-slate-100 flex items-center justify-between gap-2">
                                <span className="font-heading font-extrabold text-sm text-[#1a2029]">
                                  Detail &amp; Pembayaran
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setMobilePaymentSheetOpen(false)}
                                  aria-label="Tutup detail pembayaran"
                                  className="w-8 h-8 rounded-full bg-[#f2f4f7] text-slate-600 flex items-center justify-center cursor-pointer"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                              <div className="p-4 pb-[max(1.75rem,env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain text-center space-y-4">
                                {paymentBody}
                              </div>
                            </div>
                          </div>,
                          document.body
                        )}
                    </>
                  );
                })()}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
