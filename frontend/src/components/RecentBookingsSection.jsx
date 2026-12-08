import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { Star, CalendarDays, X } from 'lucide-react';
import { fetchRecentBookings } from '../services/api';

function formatDateShort(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${d} ${months[m - 1]} ${y}`;
}

function formatHour(h) {
  return `${String(h).padStart(2, '0')}:00`;
}

function formatRupiah(value) {
  return `Rp ${Number(value || 0).toLocaleString('id-ID')}`;
}

function statusChip(booking) {
  if (booking.booking_status === 'Selesai') {
    return { label: 'Selesai', className: 'bg-slate-100 text-slate-600' };
  }
  if (booking.payment_status === 'Belum Bayar') {
    return { label: 'Belum Bayar', className: 'bg-amber-50 text-amber-700' };
  }
  return { label: 'Terkirim', className: 'bg-[#e7f7ec] text-[#006115]' };
}

function BookingCard({ booking }) {
  const chip = statusChip(booking);
  const initial = (booking.customer_name || 'P').charAt(0).toUpperCase();
  const isSerbaguna = booking.service_type === 'serbaguna';

  return (
    <article className="snap-start shrink-0 w-[268px] sm:w-[300px] bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 bg-[#006115]">
        <span className="text-[11px] font-extrabold text-white uppercase tracking-wide">
          {isSerbaguna ? 'Gedung Serbaguna' : 'Lapangan Futsal'}
        </span>
        <span className="text-[11px] font-bold text-white/80 tabular-nums">{formatDateShort(booking.date)}</span>
      </div>

      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-full bg-[#e7f7ec] text-[#006115] font-extrabold text-[11px] flex items-center justify-center shrink-0">
              {initial}
            </span>
            <span className="text-xs font-bold text-[#1a2029] truncate">{booking.customer_name}</span>
          </div>
          <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${chip.className}`}>
            {chip.label}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#f2f4f7] flex items-center justify-center shrink-0">
            <CalendarDays className="w-4 h-4 text-[#006115]" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-extrabold text-[#1a2029] tabular-nums">
              {formatHour(booking.start_hour)} – {formatHour(booking.end_hour)} WIB
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {booking.duration} jam · {booking.booking_code}
            </div>
          </div>
          <div className="text-sm font-extrabold text-[#1a2029] tabular-nums shrink-0">
            {formatRupiah(booking.total_price)}
          </div>
        </div>
      </div>

      <div className="px-4 pb-3 flex items-start gap-1.5 text-[11px] text-slate-500">
        <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0 mt-0.5" />
        <span className="leading-snug">Jam ini sudah dipesan — cek slot lain sebelum booking, hindari bentrok!</span>
      </div>
    </article>
  );
}

function MobileBookingCard({ booking }) {
  const chip = statusChip(booking);
  const initial = (booking.customer_name || 'P').charAt(0).toUpperCase();
  const isSerbaguna = booking.service_type === 'serbaguna';

  return (
    <article className="bg-white rounded-2xl border border-slate-200/90 p-3.5 shadow-xs space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span
          className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full ${
            isSerbaguna ? 'bg-slate-100 text-slate-700' : 'bg-[#e7f7ec] text-[#006115]'
          }`}
        >
          {isSerbaguna ? 'Gedung Serbaguna' : 'Lapangan Futsal'}
        </span>
        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${chip.className}`}>
          {chip.label}
        </span>
      </div>

      <div className="flex items-center gap-2.5">
        <span className="w-9 h-9 rounded-xl bg-[#f2f4f7] flex items-center justify-center shrink-0">
          <CalendarDays className="w-4 h-4 text-[#006115]" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-extrabold text-[#1a2029] tabular-nums">
            {formatHour(booking.start_hour)} – {formatHour(booking.end_hour)} WIB
          </div>
          <div className="text-[11px] text-slate-500 truncate tabular-nums">
            {formatDateShort(booking.date)} · {booking.duration} jam
          </div>
        </div>
        <div className="text-xs font-extrabold text-[#006115] tabular-nums shrink-0">
          {formatRupiah(booking.total_price)}
        </div>
      </div>

      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-6 h-6 rounded-full bg-[#f2f4f7] text-[#1a2029] font-bold text-[10px] flex items-center justify-center shrink-0">
            {initial}
          </span>
          <span className="text-xs font-semibold text-slate-700 truncate">{booking.customer_name}</span>
        </div>
        <span className="text-[10px] font-mono font-semibold text-slate-400 shrink-0">
          {booking.booking_code}
        </span>
      </div>
    </article>
  );
}

export default function RecentBookingsSection() {
  const { pathname } = useLocation();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  useEffect(() => {
    if (pathname !== '/') {
      setMobileSheetOpen(false);
    }
  }, [pathname]);

  const load = useCallback(async () => {
    try {
      const data = await fetchRecentBookings(8);
      setBookings(data);
    } catch {
      setBookings([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!loading && bookings.length === 0) return null;

  return (
    <section className="bg-white py-4 sm:py-6">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between gap-3 mb-3.5">
          <div>
            <h2 className="font-heading text-lg sm:text-xl font-extrabold text-[#1a2029] tracking-tight">
              Pesanan Terakhir
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">Lihat riwayat pesanan terbaru dari pelanggan lain!</p>
          </div>
          <Link
            to="/pesan"
            className="hidden sm:inline-flex items-center px-3.5 py-1.5 rounded-full border-2 border-slate-300 text-xs font-extrabold text-[#1a2029] hover:border-[#00a223] hover:text-[#006115] transition-colors whitespace-nowrap"
          >
            Lihat Semua
          </Link>
        </div>

        {loading ? (
          <div className="flex gap-4 overflow-hidden">
            {[0, 1, 2].map((i) => (
              <div key={i} className="shrink-0 w-[268px] sm:w-[300px] h-[168px] rounded-2xl bg-[#f2f4f7] animate-pulse" />
            ))}
          </div>
        ) : (
          <>
            {/* Mobile: compact 2-card preview + Bottom-Sheet popup (zero long scroll) */}
            <div className="flex flex-col md:hidden gap-2.5">
              {bookings.slice(0, 2).map((b) => (
                <MobileBookingCard key={b.booking_code} booking={b} />
              ))}
              {bookings.length > 2 && (
                <button
                  type="button"
                  onClick={() => setMobileSheetOpen(true)}
                  className="w-full py-2.5 rounded-full bg-[#f2f4f7] hover:bg-slate-200/70 text-xs font-extrabold text-[#006115] transition-colors cursor-pointer"
                >
                  Lihat Semua Pesanan ({bookings.length})
                </button>
              )}
            </div>

            {mobileSheetOpen &&
              typeof document !== 'undefined' &&
              createPortal(
                <div
                  className="md:hidden fixed inset-0 z-[60] bg-black/55 backdrop-blur-[1px] flex items-end pt-16"
                  role="dialog"
                  aria-modal="true"
                  onClick={() => setMobileSheetOpen(false)}
                >
                  <div
                    className="w-full bg-white rounded-t-3xl max-h-[76dvh] flex flex-col overflow-hidden shadow-2xl"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="pt-2.5 pb-1 flex justify-center">
                      <span className="w-10 h-1 rounded-full bg-slate-300" />
                    </div>
                    <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-heading font-extrabold text-sm text-[#1a2029]">
                          Pesanan Terakhir ({bookings.length})
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          Slot terbaru yang sudah terisi agar mudah hindari bentrok
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setMobileSheetOpen(false)}
                        aria-label="Tutup daftar pesanan"
                        className="w-8 h-8 rounded-full bg-[#f2f4f7] text-slate-600 flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="p-4 overflow-y-auto space-y-2.5 bg-[#f8faf9]">
                      {bookings.map((b) => (
                        <MobileBookingCard key={b.booking_code} booking={b} />
                      ))}
                    </div>
                    <div className="p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2.5 border-t border-slate-100 bg-white">
                      <Link
                        to="/pesan"
                        onClick={() => setMobileSheetOpen(false)}
                        className="block w-full py-3 rounded-full bg-[#006115] text-white text-center text-xs font-extrabold shadow-sm"
                      >
                        Pesan Slot Sekarang
                      </Link>
                    </div>
                  </div>
                </div>,
                document.body
              )}

            {/* Desktop: original horizontal layout untouched */}
            <div className="hidden md:flex gap-4 overflow-x-auto snap-x snap-mandatory pb-1">
              {bookings.map((b) => (
                <BookingCard key={b.booking_code} booking={b} />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
