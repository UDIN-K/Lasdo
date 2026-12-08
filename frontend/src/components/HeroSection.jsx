import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import {
  Calendar,
  Clock,
  ChevronLeft,
  ChevronRight,
  CalendarCheck,
  RefreshCw,
  X,
  Tag,
} from 'lucide-react';
import venueCourtImg from '../assets/images/venue_futsal_court_1795716184209.jpg';
import hallImg from '../assets/images/venue_multipurpose_hall_1795716184581.jpg';
import { buildQuickDates, formatHour, formatRupiah } from '../utils/bookingHelpers';

function SerratedTicketIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M4 3h16a1 1 0 0 1 1 1v16.2a.6.6 0 0 1-.95.48L18 19.2l-2 1.5a.6.6 0 0 1-.72 0L13.3 19.2l-2 1.5a.6.6 0 0 1-.72 0l-2-1.5-2.05 1.48A.6.6 0 0 1 5.6 20.2V20L4 20.68A.6.6 0 0 1 3 20.2V4a1 1 0 0 1 1-1zm3.5 5a1 1 0 0 0 0 2h9a1 1 0 1 0 0-2h-9zm0 4a1 1 0 0 0 0 2h6a1 1 0 1 0 0-2h-6z" />
    </svg>
  );
}

export default function HeroSection({
  selectedDate,
  onDateChange,
  serviceType,
  onServiceChange,
  scheduleData,
  isLoadingSchedule,
  scheduleError,
  onReloadSchedule,
}) {
  const { pathname } = useLocation();
  const [pageIndex, setPageIndex] = useState(0);
  const [mobileSheet, setMobileSheet] = useState(null); // null | 'slots' | 'pricing'
  const quickDates = useMemo(() => buildQuickDates(5), []);

  useEffect(() => {
    if (pathname !== '/') {
      setMobileSheet(null);
    }
  }, [pathname]);

  const availableSlots = useMemo(() => {
    if (!scheduleData?.slots) return [];
    return scheduleData.slots.filter((s) => s.isAvailable);
  }, [scheduleData]);

  useEffect(() => {
    setPageIndex(0);
    setMobileSheet(null);
  }, [selectedDate, serviceType]);

  const pageSize = 5;
  const maxPage = Math.max(0, Math.ceil(availableSlots.length / pageSize) - 1);
  const safePage = Math.min(pageIndex, maxPage);
  const visibleSlots = availableSlots.slice(safePage * pageSize, safePage * pageSize + pageSize);

  const selectedQuickDate = quickDates.find((d) => d.dateStr === selectedDate);
  const dateDisplayLabel = selectedQuickDate
    ? `${selectedQuickDate.label}, ${selectedQuickDate.dateFormatted}`
    : selectedDate;

  const isPeakHour = (hour) => hour >= 17 && hour <= 21;

  const getSlotCategoryLabel = (hour) => {
    if (serviceType === 'serbaguna') return 'Gedung Serbaguna';
    if (scheduleData?.holiday?.isHoliday) return 'Tarif Libur Nasional';
    if (scheduleData?.isWeekend) return 'Tarif Akhir Pekan';
    if (hour >= 17) return 'Tarif Malam (17–24)';
    return 'Tarif Siang (06–17)';
  };

  const heroImage = serviceType === 'serbaguna' ? hallImg : venueCourtImg;

  const bookingUrl = (slot) =>
    `/pesan?date=${encodeURIComponent(selectedDate)}&service=${serviceType}&hour=${slot.hour}`;

  return (
    <section id="slot-kosong" className="bg-white pt-4 sm:pt-6 pb-2">
      <h1 className="sr-only">
        Lasdo Family Futsal: Cek Slot Kosong &amp; Booking Lapangan Futsal dan Gedung Serbaguna
      </h1>

      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="rounded-2xl sm:rounded-[20px] overflow-hidden border border-slate-200/90 shadow-sm relative bg-[#f2f4f7]">
          <div className="relative bg-gradient-to-br from-[#006115] via-[#006a18] to-[#005212] text-white px-4 sm:px-7 pt-5 sm:pt-6 pb-24 sm:pb-28 overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none select-none absolute -top-2 right-2 sm:right-6 flex items-center gap-4 opacity-15"
            >
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 border-white/60 bg-white/10 -rotate-12 flex items-center justify-center">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="w-9 h-9">
                  <path d="M7 15l5-5 5 5M7 9l5-5 5 5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 border-white/60 bg-white/10 rotate-6 flex items-center justify-center">
                <div className="w-8 h-8 rounded-full border-2 border-white" />
              </div>
              <div className="hidden sm:flex w-24 h-16 rounded-xl border-2 border-white/60 bg-white/10 rotate-12 items-center justify-between px-3">
                <div className="h-full border-r-2 border-dashed border-white/60 pr-2 flex items-center">
                  <span className="w-2 h-2 rounded-full bg-white" />
                </div>
                <span className="font-heading font-extrabold text-2xl">L</span>
              </div>
            </div>

            {/* Banner Title + Service/Date Filter Row */}
            <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5">
                <h2 className="font-heading text-lg sm:text-xl font-extrabold tracking-tight text-white">
                  Slot Kosong Hari Ini
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-white/15 text-[11px] font-bold text-emerald-100">
                  Real-time
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div
                  className="inline-flex p-0.5 rounded-xl bg-black/20 border border-white/15"
                  role="group"
                  aria-label="Pilih Layanan"
                >
                  <button
                    type="button"
                    onClick={() => onServiceChange('futsal')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      serviceType === 'futsal'
                        ? 'bg-white text-[#006115] shadow-xs'
                        : 'text-emerald-100 hover:text-white'
                    }`}
                  >
                    Futsal
                  </button>
                  <button
                    type="button"
                    onClick={() => onServiceChange('serbaguna')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      serviceType === 'serbaguna'
                        ? 'bg-white text-[#006115] shadow-xs'
                        : 'text-emerald-100 hover:text-white'
                    }`}
                  >
                    Serbaguna
                  </button>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {quickDates.slice(0, 3).map((d) => {
                    const active = selectedDate === d.dateStr;
                    return (
                      <button
                        key={d.dateStr}
                        type="button"
                        onClick={() => onDateChange(d.dateStr)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer border ${
                          active
                            ? 'bg-white border-white text-[#006115]'
                            : 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                        }`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                  <input
                    type="date"
                    aria-label="Pilih tanggal slot kosong"
                    value={selectedDate}
                    onChange={(e) => e.target.value && onDateChange(e.target.value)}
                    className="h-7 px-2 rounded-lg border border-white/20 bg-white/10 text-xs font-bold text-white focus:bg-white focus:text-[#1a2029] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 pt-3 pb-4 border-t border-b border-white/15">
              <div className="flex flex-wrap items-center gap-5 sm:gap-9">
                {/* Stat 1: Slot Tersedia */}
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white text-[#00a223] flex items-center justify-center shadow-sm shrink-0">
                    <CalendarCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-heading font-extrabold text-sm sm:text-lg leading-tight tabular-nums">
                      {scheduleData ? `${availableSlots.length} Slot Kosong` : 'Memuat...'}
                    </div>
                    <div className="text-[11px] sm:text-xs text-emerald-100/85">
                      {dateDisplayLabel}
                    </div>
                  </div>
                </div>

                {/* Stat 2: Jam Operasional */}
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white text-[#00a223] flex items-center justify-center shadow-sm shrink-0">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-heading font-extrabold text-sm sm:text-lg leading-tight tabular-nums">
                      06:00 – 24:00
                    </div>
                    <div className="text-[11px] sm:text-xs text-emerald-100/85">
                      18 Slot Harian WIB
                    </div>
                  </div>
                </div>

                {/* Stat 3: Tarif Mulai */}
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white text-[#00a223] flex items-center justify-center shadow-sm shrink-0">
                    <SerratedTicketIcon className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-heading font-extrabold text-sm sm:text-lg leading-tight tabular-nums">
                      {serviceType === 'serbaguna' ? 'Rp 300.000/jam' : 'Mulai Rp 100rb'}
                    </div>
                    <div className="text-[11px] sm:text-xs text-emerald-100/85">
                      {scheduleData?.holiday?.isHoliday
                        ? `Libur: ${scheduleData.holiday.name}`
                        : scheduleData?.isWeekend
                        ? 'Tarif Akhir Pekan'
                        : 'Harga Terkunci'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Carousel Page Controls (Desktop) */}
              {availableSlots.length > pageSize && (
                <div className="hidden md:flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                    disabled={safePage === 0}
                    aria-label="Slot kosong sebelumnya"
                    className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-40 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-bold tabular-nums px-1">
                    {safePage + 1}/{maxPage + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPageIndex((p) => Math.min(maxPage, p + 1))}
                    disabled={safePage >= maxPage}
                    aria-label="Slot kosong berikutnya"
                    className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-40 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* BOTTOM ~40%: Cool Light Gray + STRADDLING SLOT CARDS */}
          <div className="bg-[#f2f4f7] px-3 sm:px-7 pb-5 sm:pb-6">
            <div className="-mt-20 sm:-mt-24 relative z-20">
              {isLoadingSchedule ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 sm:gap-4">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div
                      key={i}
                      className={`rounded-2xl bg-white p-3 border border-slate-200 shadow-sm animate-pulse ${
                        i === 2 ? 'md:scale-[1.03]' : ''
                      }`}
                    >
                      <div className="h-28 sm:h-32 rounded-xl bg-slate-200 mb-3" />
                      <div className="h-4 w-24 bg-slate-200 rounded mb-2" />
                      <div className="h-3 w-20 bg-slate-100 rounded mb-4" />
                      <div className="h-8 w-full bg-slate-100 rounded-full" />
                    </div>
                  ))}
                </div>
              ) : scheduleError ? (
                <div className="bg-white rounded-2xl border border-red-200 p-6 text-center shadow-sm">
                  <p className="text-sm font-semibold text-red-700 mb-3">{scheduleError}</p>
                  <Link
                    to="/pesan"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#00a223] text-white text-xs font-bold hover:bg-[#006115] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Cek Jadwal Lengkap
                  </Link>
                </div>
              ) : availableSlots.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-md">
                  <Calendar className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  <h3 className="font-heading font-bold text-base text-[#1a2029]">
                    Semua Slot Tanggal Ini Sudah Terisi
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 mb-4">
                    Pilih tanggal besok atau tanggal lain di atas untuk melihat jam kosong.
                  </p>
                  <Link
                    to="/pesan"
                    className="px-5 py-2 rounded-full bg-[#00a223] hover:bg-[#006115] text-white text-xs font-bold cursor-pointer"
                  >
                    Cek Jadwal Lengkap
                  </Link>
                </div>
              ) : (
                <>
                  {/* Mobile: compact 3-slot list + Bottom-Sheet popups (zero long vertical scroll, Ref 2 style) */}
                  <div className="flex flex-col md:hidden gap-2.5">
                    {availableSlots.slice(0, 3).map((slot) => {
                      const price =
                        serviceType === 'serbaguna' ? slot.serbagunaPrice : slot.futsalPrice;
                      const peak = isPeakHour(slot.hour);

                      return (
                        <Link
                          key={slot.hour}
                          to={bookingUrl(slot)}
                          className="group rounded-2xl bg-white p-3 border border-slate-200/90 shadow-xs hover:border-[#00a223] active:scale-[0.99] flex items-center justify-between gap-3 transition-all cursor-pointer"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-2">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  peak
                                    ? 'bg-amber-50 text-amber-700 border border-amber-200/80'
                                    : 'bg-[#e7f7ec] text-[#006115]'
                                }`}
                              >
                                {peak ? 'Jam Favorit' : 'Tersedia'}
                              </span>
                              <span className="text-[11px] text-slate-500 truncate">
                                {getSlotCategoryLabel(slot.hour)}
                              </span>
                            </div>

                            <h3 className="font-heading font-extrabold text-base text-[#1a2029] tabular-nums leading-tight">
                              {formatHour(slot.hour)} – {formatHour(slot.endHour)} WIB
                            </h3>

                            <div className="flex items-center gap-2 pt-0.5">
                              <span className="font-heading font-extrabold text-sm text-[#006115] tabular-nums">
                                {formatRupiah(price)}
                                <span className="text-[11px] font-medium text-slate-400">/jam</span>
                              </span>
                            </div>
                          </div>

                          <div className="relative w-24 h-20 rounded-xl overflow-hidden bg-slate-900 shrink-0">
                            <img
                              src={heroImage}
                              alt=""
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
                            <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-full bg-[#00a223] text-white text-[10px] font-bold shadow-xs">
                              Pesan
                            </span>
                          </div>
                        </Link>
                      );
                    })}

                    <div className="grid grid-cols-2 gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setMobileSheet('slots')}
                        className="py-2.5 px-3 rounded-full bg-[#006115] text-white text-xs font-extrabold shadow-xs active:scale-[0.99] transition-all cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>Semua Slot ({availableSlots.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setMobileSheet('pricing')}
                        className="py-2.5 px-3 rounded-full bg-white border border-slate-200 text-[#1a2029] text-xs font-extrabold hover:border-[#00a223] active:scale-[0.99] transition-all cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <Tag className="w-3.5 h-3.5 text-[#006115]" />
                        <span>Tarif Resmi</span>
                      </button>
                    </div>
                  </div>

                  {/* Mobile Bottom-Sheet Popup: Semua Slot / Tarif Resmi (Portal z-[60] above bottom nav & chat) */}
                  {mobileSheet &&
                    typeof document !== 'undefined' &&
                    createPortal(
                      <div
                        className="md:hidden fixed inset-0 z-[60] bg-black/55 backdrop-blur-[1px] flex items-end pt-16"
                        role="dialog"
                        aria-modal="true"
                        onClick={() => setMobileSheet(null)}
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
                                {mobileSheet === 'slots'
                                  ? `Semua Slot Kosong (${availableSlots.length})`
                                  : 'Tarif Sewa Resmi Arena'}
                              </h3>
                              <p className="text-[11px] text-slate-500">
                                {mobileSheet === 'slots'
                                  ? `${dateDisplayLabel} · ${serviceType === 'serbaguna' ? 'Gedung Serbaguna' : 'Lapangan Futsal'}`
                                  : 'Harga otomatis terkunci saat pesanan dibuat'}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setMobileSheet(null)}
                              aria-label="Tutup popup"
                              className="w-8 h-8 rounded-full bg-[#f2f4f7] text-slate-600 flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="p-4 overflow-y-auto space-y-2.5">
                            {mobileSheet === 'slots' ? (
                              <div className="grid grid-cols-2 gap-2">
                                {availableSlots.map((slot) => {
                                  const price =
                                    serviceType === 'serbaguna' ? slot.serbagunaPrice : slot.futsalPrice;
                                  const peak = isPeakHour(slot.hour);
                                  return (
                                    <Link
                                      key={slot.hour}
                                      to={bookingUrl(slot)}
                                      onClick={() => setMobileSheet(null)}
                                      className="p-3 rounded-2xl border border-slate-200 bg-[#f8faf9] hover:border-[#00a223] active:scale-[0.99] transition-all flex flex-col gap-1"
                                    >
                                      <div className="flex items-center justify-between gap-1">
                                        <span className="font-heading font-extrabold text-xs text-[#1a2029] tabular-nums">
                                          {formatHour(slot.hour)} – {formatHour(slot.endHour)}
                                        </span>
                                        <span
                                          className={`w-2 h-2 rounded-full ${
                                            peak ? 'bg-amber-500' : 'bg-[#00a223]'
                                          }`}
                                        />
                                      </div>
                                      <span className="text-xs font-extrabold text-[#006115] tabular-nums">
                                        {formatRupiah(price)}
                                      </span>
                                      <span className="text-[10px] text-slate-500 truncate">
                                        {peak ? 'Jam Favorit' : 'Tersedia'}
                                      </span>
                                    </Link>
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="space-y-2.5">
                                {[
                                  {
                                    title: 'Futsal Siang (06:00 – 17:00)',
                                    price: 'Rp 100.000 / jam',
                                    desc: 'Senin–Jumat · Cocok untuk pelajar & latihan rutin',
                                    to: '/pesan?service=futsal',
                                  },
                                  {
                                    title: 'Futsal Malam & Akhir Pekan',
                                    price: 'Rp 150.000 / jam',
                                    desc: '17:00–24:00, Sabtu–Minggu & Libur Nasional',
                                    to: '/pesan?service=futsal',
                                  },
                                  {
                                    title: 'Gedung Serbaguna (Full Hall)',
                                    price: 'Rp 300.000 / jam',
                                    desc: 'Termasuk panggung & sound system acara warga',
                                    to: '/pesan?service=serbaguna',
                                  },
                                ].map((item) => (
                                  <Link
                                    key={item.title}
                                    to={item.to}
                                    onClick={() => setMobileSheet(null)}
                                    className="block p-3.5 rounded-2xl border border-slate-200 bg-[#f8faf9] hover:border-[#00a223] transition-colors"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-heading font-extrabold text-xs text-[#1a2029]">
                                        {item.title}
                                      </span>
                                      <span className="text-xs font-extrabold text-[#006115] tabular-nums shrink-0">
                                        {item.price}
                                      </span>
                                    </div>
                                    <p className="text-[11px] text-slate-500 mt-1">{item.desc}</p>
                                  </Link>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2.5 border-t border-slate-100 bg-white">
                            <Link
                              to={`/pesan?date=${encodeURIComponent(selectedDate)}&service=${serviceType}`}
                              onClick={() => setMobileSheet(null)}
                              className="block w-full py-3 rounded-full bg-[#006115] text-white text-center text-xs font-extrabold shadow-sm"
                            >
                              Buka Halaman Pemesanan Lengkap
                            </Link>
                          </div>
                        </div>
                      </div>,
                      document.body
                    )}

                  <div className="hidden md:grid md:grid-cols-5 gap-4 items-stretch">
                    {visibleSlots.map((slot, idx) => {
                      const price =
                        serviceType === 'serbaguna' ? slot.serbagunaPrice : slot.futsalPrice;
                      const peak = isPeakHour(slot.hour);
                      const featuredIdx =
                        visibleSlots.length >= 3 ? 2 : Math.floor(visibleSlots.length / 2);
                      const isFeatured = idx === featuredIdx;

                      return (
                        <Link
                          key={slot.hour}
                          to={bookingUrl(slot)}
                          className={`rounded-2xl bg-white p-2 flex flex-col justify-between transition-all duration-200 cursor-pointer group ${
                            isFeatured
                              ? 'border-2 border-[#00a223] shadow-xl md:-my-2 z-10'
                              : 'border border-slate-200/90 shadow-md hover:-translate-y-1 hover:shadow-lg'
                          }`}
                        >
                          <div>
                            <div
                              className={`relative rounded-xl overflow-hidden bg-slate-900 ${
                                isFeatured ? 'h-36' : 'h-32'
                              }`}
                            >
                              <img
                                src={heroImage}
                                alt=""
                                className="w-full h-full object-cover opacity-75 group-hover:scale-105 transition-transform duration-300"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/15" />

                              <div className="absolute inset-0 flex flex-col items-center justify-center text-white px-2 text-center">
                                <span className="font-heading font-extrabold text-2xl lg:text-[26px] tracking-tight leading-none drop-shadow">
                                  {formatHour(slot.hour)}
                                </span>
                                <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-300 mt-1">
                                  s/d {formatHour(slot.endHour)} WIB
                                </span>
                              </div>

                              <div className="absolute bottom-0 left-0 flex items-center">
                                <span
                                  className={`px-2 py-0.5 text-[10px] font-extrabold uppercase text-white rounded-tr-lg border-t border-r border-white/85 ${
                                    peak ? 'bg-[#e11d48]' : 'bg-[#00a223]'
                                  }`}
                                >
                                  {peak ? 'PRIME' : 'KOSONG'}
                                </span>
                                {isFeatured && (
                                  <span className="px-2 py-0.5 text-[10px] font-extrabold uppercase text-white bg-[#2563eb] rounded-tr-lg border-t border-r border-white/85 -ml-0.5">
                                    POPULER
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="px-2.5 pt-3 pb-2.5">
                              <h3
                                className={`font-heading font-extrabold text-[#1a2029] leading-snug ${
                                  isFeatured ? 'text-base' : 'text-sm'
                                }`}
                              >
                                {formatHour(slot.hour)} – {formatHour(slot.endHour)} WIB
                              </h3>
                              <p className="text-xs text-slate-500 mt-0.5">
                                {getSlotCategoryLabel(slot.hour)}
                              </p>
                            </div>
                          </div>

                          {isFeatured ? (
                            <div className="px-2 pb-2 pt-1">
                              <div className="text-[11px] text-slate-500 mb-2 flex items-center justify-between px-1">
                                <span>Tarif sewa</span>
                                <strong className="text-[#006115] font-extrabold tabular-nums">
                                  {formatRupiah(price)}/jam
                                </strong>
                              </div>
                              <span className="block w-full py-2 rounded-full border border-slate-300 bg-white text-center text-xs font-extrabold text-[#1a2029] group-hover:bg-[#00a223] group-hover:text-white group-hover:border-[#00a223] transition-colors">
                                Pesan Sekarang
                              </span>
                            </div>
                          ) : (
                            <div className="px-2.5 pt-2.5 pb-2 border-t border-dashed border-slate-200 flex items-center justify-between">
                              <div>
                                <div className="font-heading font-extrabold text-sm text-[#1a2029] tabular-nums">
                                  {formatRupiah(price)}
                                </div>
                                <div className="text-[11px] text-slate-500">per jam · Kosong</div>
                              </div>
                              <span className="w-8 h-8 rounded-lg bg-[#1e293b] group-hover:bg-[#00a223] text-white flex items-center justify-center transition-colors">
                                <SerratedTicketIcon className="w-4 h-4" />
                              </span>
                            </div>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            {/* Bottom Strip inside Gray Lower Zone */}
            <div className="mt-5 pt-3 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
              <span>
                Klik kartu jam kosong di atas untuk langsung mengisi form pemesanan ({availableSlots.length} dari{' '}
                {scheduleData?.totalSlots || 18} slot tersedia).
              </span>
              <Link
                to="/pesan"
                className="font-bold text-[#006115] hover:underline text-left sm:text-right shrink-0 cursor-pointer"
              >
                Lihat Semua {scheduleData?.totalSlots || 18} Slot &amp; Form Booking →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
