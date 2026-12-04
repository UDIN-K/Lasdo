import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Star, CalendarDays } from 'lucide-react';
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

export default function RecentBookingsSection() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);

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
          <div className="flex gap-4 overflow-x-auto snap-x snap-mandatory pb-1">
            {bookings.map((b) => (
              <BookingCard key={b.booking_code} booking={b} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
