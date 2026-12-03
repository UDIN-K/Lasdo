import React, { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Copy,
  Check,
  RefreshCw,
} from 'lucide-react';
import { fetchSchedule, createBooking } from '../services/api';
import {
  buildQuickDates,
  computePreviewPrice,
  formatHour,
  formatHourRange,
  formatRupiah,
  getDurationOptions,
  isValidIndonesianPhone,
} from '../utils/bookingHelpers';

function getTodayDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function ScheduleSection({
  scheduleData: propScheduleData,
  isLoadingSchedule: propIsLoading,
  scheduleError: propError,
  onReloadSchedule,
  onBookingSuccess,
}) {
  const [searchParams, setSearchParams] = useSearchParams();

  const urlDate = searchParams.get('date') || getTodayDateString();
  const urlService = searchParams.get('service') || 'futsal';
  const urlHour = searchParams.get('hour');

  const [localScheduleData, setLocalScheduleData] = useState(null);
  const [localIsLoading, setLocalIsLoading] = useState(false);
  const [localError, setLocalError] = useState(null);

  const scheduleData = propScheduleData !== undefined ? propScheduleData : localScheduleData;
  const setScheduleData =
    propScheduleData !== undefined ? () => {} : setLocalScheduleData;
  const isLoadingSchedule = propIsLoading !== undefined ? propIsLoading : localIsLoading;
  const scheduleError = propError !== undefined ? propError : localError;

  const [clashWarning, setClashWarning] = useState(null);

  const [customerName, setCustomerName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [startHour, setStartHour] = useState(urlHour ? parseInt(urlHour, 10) : 19);
  const [duration, setDuration] = useState(1);
  const [eventNotes, setEventNotes] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState(null);
  const [createdBooking, setCreatedBooking] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const quickDates = useMemo(() => buildQuickDates(7), []);

  const loadSchedule = async (dateToLoad = urlDate) => {
    if (onReloadSchedule) {
      setClashWarning(null);
      await onReloadSchedule(dateToLoad);
      return;
    }
    setLocalIsLoading(true);
    setLocalError(null);
    setClashWarning(null);
    try {
      const data = await fetchSchedule(dateToLoad);
      setLocalScheduleData(data);
    } catch (err) {
      setLocalError(err.message || 'Gagal memuat jadwal.');
    } finally {
      setLocalIsLoading(false);
    }
  };

  useEffect(() => {
    setClashWarning(null);
    if (onReloadSchedule) {
      if (scheduleData?.date !== urlDate) {
        onReloadSchedule(urlDate);
      }
    } else {
      loadSchedule(urlDate);
    }
  }, [urlDate]);

  useEffect(() => {
    if (urlHour) {
      const parsed = parseInt(urlHour, 10);
      if (!Number.isNaN(parsed)) {
        setStartHour(parsed);
        setDuration(1);
      }
    }
  }, [urlHour]);

  useEffect(() => {
    if (!scheduleData?.slots) return;
    const currentSlot = scheduleData.slots.find((s) => s.hour === startHour);
    if (!currentSlot || !currentSlot.isAvailable) {
      const firstAvailable = scheduleData.slots.find((s) => s.isAvailable);
      if (firstAvailable) {
        setStartHour(firstAvailable.hour);
        setDuration(1);
      }
    }
  }, [scheduleData, startHour]);

  const durationOptions = useMemo(() => {
    return getDurationOptions(scheduleData?.slots || [], startHour, 5);
  }, [scheduleData, startHour]);

  useEffect(() => {
    if (durationOptions.length === 0) return;
    const currentOpt = durationOptions.find((opt) => opt.duration === duration);
    if (!currentOpt || !currentOpt.isAvailable) {
      const firstValid = durationOptions.find((opt) => opt.isAvailable);
      if (firstValid) setDuration(firstValid.duration);
    }
  }, [durationOptions, duration]);

  const preview = useMemo(
    () => computePreviewPrice(scheduleData, urlService, startHour, duration),
    [scheduleData, urlService, startHour, duration]
  );

  const handleDateChange = (dateStr) => {
    setSearchParams({ date: dateStr, service: urlService, hour: '' }, { replace: true });
  };

  const handleServiceChange = (svc) => {
    setSearchParams({ date: urlDate, service: svc, hour: '' }, { replace: true });
  };

  const handleSlotClick = (slot) => {
    if (!slot.isAvailable) {
      const nextFree = scheduleData?.slots.find((s) => s.isAvailable && s.hour > slot.hour)
        || scheduleData?.slots.find((s) => s.isAvailable);
      setClashWarning({
        hour: slot.timeLabel,
        service: slot.booking?.service_type === 'serbaguna' ? 'Gedung Serbaguna' : 'Futsal',
        nextFreeHour: nextFree ? nextFree.hour : null,
      });
      return;
    }

    setClashWarning(null);
    setBookingError(null);
    setStartHour(slot.hour);
    setDuration(1);
    setSearchParams(
      { date: urlDate, service: urlService, hour: String(slot.hour) },
      { replace: true }
    );
  };

  const phoneIsValid = !phoneNumber || isValidIndonesianPhone(phoneNumber);
  const selectedDurationValid = durationOptions.find((d) => d.duration === duration)?.isAvailable ?? true;

  const handleBookingSubmit = async (e) => {
    e.preventDefault();
    setPhoneTouched(true);
    setBookingError(null);

    if (!isValidIndonesianPhone(phoneNumber)) {
      setBookingError('Masukkan nomor WhatsApp Indonesia yang valid (contoh: 081234567890).');
      return;
    }

    if (!selectedDurationValid) {
      setBookingError('Durasi yang dipilih bertabrakan dengan jam yang sudah terisi.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await createBooking({
        customer_name: customerName,
        phone_number: phoneNumber,
        date: urlDate,
        start_hour: startHour,
        duration,
        service_type: urlService,
        event_notes: eventNotes,
      });

      setCreatedBooking(res.data);
      try {
        const stored = JSON.parse(localStorage.getItem('lasdo_recent_bookings') || '[]');
        const nextList = [res.data.booking.booking_code, ...stored.filter((c) => c !== res.data.booking.booking_code)].slice(0, 10);
        localStorage.setItem('lasdo_recent_bookings', JSON.stringify(nextList));
      } catch {
        // ignore storage errors
      }
      window.dispatchEvent(new Event('lasdo:booking-updated'));
      if (onReloadSchedule) {
        await onReloadSchedule(urlDate);
      } else {
        const updatedSchedule = await fetchSchedule(urlDate);
        setLocalScheduleData(updatedSchedule);
      }

      if (onBookingSuccess) {
        onBookingSuccess(res.data.booking.booking_code);
      }
    } catch (err) {
      setBookingError(err.message || 'Gagal mengajukan pemesanan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetForNewBooking = () => {
    setCreatedBooking(null);
    setCustomerName('');
    setPhoneNumber('');
    setPhoneTouched(false);
    setEventNotes('');
    setBookingError(null);
    const firstAvailable = scheduleData?.slots.find((s) => s.isAvailable);
    if (firstAvailable) {
      setStartHour(firstAvailable.hour);
      setDuration(1);
      setSearchParams(
        { date: urlDate, service: urlService, hour: String(firstAvailable.hour) },
        { replace: true }
      );
    }
  };

  const handleCopyBookingCode = (code) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  return (
    <section id="jadwal" className="py-7 sm:py-9 bg-white scroll-mt-20">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="rounded-2xl sm:rounded-[20px] bg-[#f2f4f7] p-4 sm:p-7 border border-slate-200/80">
          {/* Direct Heading */}
          <div className="max-w-2xl mb-6">
            <h2 className="font-heading text-xl sm:text-2xl font-extrabold text-[#1a2029] tracking-tight">
              Semua Jadwal &amp; Form Pemesanan
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Pilih tanggal dan klik jam yang masih kosong untuk mengunci slot serta tarif sewa.
            </p>
          </div>

          {/* Date & Service Toolbar */}
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 mb-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
                {quickDates.map((item) => {
                  const isSelected = urlDate === item.dateStr;
                  return (
                    <button
                      key={item.dateStr}
                      type="button"
                      onClick={() => handleDateChange(item.dateStr)}
                      aria-pressed={isSelected}
                      className={`px-3.5 py-2 rounded-md text-left shrink-0 transition-colors cursor-pointer border ${
                        isSelected
                          ? 'bg-emerald-700 border-emerald-700 text-white'
                          : 'bg-stone-50 border-stone-200 text-zinc-700 hover:bg-stone-100'
                      }`}
                    >
                      <span className={`text-[11px] font-medium block ${isSelected ? 'text-emerald-100' : 'text-zinc-500'}`}>
                        {item.label}
                      </span>
                      <span className="text-xs sm:text-sm font-bold block whitespace-nowrap">
                        {item.dateFormatted}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div
                className="inline-flex p-0.5 rounded-xl bg-[#f2f4f7] border border-slate-200"
                role="group"
                aria-label="Pilih Layanan"
              >
                <button
                  type="button"
                  onClick={() => handleServiceChange('futsal')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    urlService === 'futsal'
                      ? 'bg-[#00a223] text-white shadow-xs'
                      : 'text-slate-600 hover:text-[#1a2029]'
                  }`}
                >
                  Futsal Indoor
                </button>
                <button
                  type="button"
                  onClick={() => handleServiceChange('serbaguna')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    urlService === 'serbaguna'
                      ? 'bg-[#00a223] text-white shadow-xs'
                      : 'text-slate-600 hover:text-[#1a2029]'
                  }`}
                >
                  Gedung Serbaguna
                </button>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
              <span className="text-slate-600 font-medium">
                Tanggal: <span className="text-[#1a2029] font-bold tabular-nums">{urlDate}</span>
              </span>
              <span className="text-slate-600 font-medium">
                Layanan:{" "}
                {urlService === 'serbaguna' ? 'Gedung Serbaguna' : 'Lapangan Futsal'}
              </span>
            </div>
          </div>

          {/* Schedule Grid + Booking Form */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Slot Grid */}
            <div className="lg:col-span-7 space-y-4">
              {isLoadingSchedule ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 sm:gap-4">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div
                      key={i}
                      className={`rounded-2xl bg-white p-3 border border-slate-200 shadow-sm animate-pulse ${
                        i === 2 ? 'lg:scale-[1.03]' : ''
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
                  <button
                    type="button"
                    onClick={() => onReloadSchedule(urlDate)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#00a223] text-white text-xs font-bold hover:bg-[#006115] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Muat Ulang Slot
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-heading font-bold text-sm sm:text-base text-[#1a2029]">
                      Pilih Slot Jam ({scheduleData?.operationalHours || '06:00 - 24:00 WIB'})
                    </h3>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {scheduleData?.availableSlotsCount ?? 0} dari {scheduleData?.totalSlots ?? 18} kosong
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {(scheduleData?.slots || []).map((slot) => {
                      const isSelected = startHour === slot.hour;
                      const isAvailable = slot.isAvailable;
                      const slotPrice =
                        urlService === 'serbaguna' ? slot.serbagunaPrice : slot.futsalPrice;
                      return (
                        <button
                          key={slot.hour}
                          type="button"
                          onClick={() => handleSlotClick(slot)}
                          aria-pressed={isSelected}
                          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                            !isAvailable
                              ? 'bg-stone-100 border-stone-200 text-stone-400'
                              : isSelected
                              ? 'bg-[#006115] border-[#006115] text-white shadow-sm'
                              : 'bg-white border-slate-200 text-[#1a2029] hover:border-[#00a223]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-heading font-bold text-xs sm:text-sm tabular-nums">
                              {formatHour(slot.hour)} – {formatHour(slot.endHour)}
                            </span>
                            <span
                              className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                                !isAvailable
                                  ? 'bg-stone-200 text-stone-500'
                                  : isSelected
                                  ? 'bg-[#00a223] text-white'
                                  : 'bg-[#e7f7ec] text-[#006115]'
                              }`}
                            >
                              {isAvailable ? 'Kosong' : 'Terisi'}
                            </span>
                          </div>
                          <div
                            className={`text-[11px] mt-1 tabular-nums ${
                              !isAvailable
                                ? 'text-stone-400'
                                : isSelected
                                ? 'text-emerald-100'
                                : 'text-slate-500'
                            }`}
                          >
                            {isAvailable
                              ? `${formatRupiah(slotPrice)} / jam`
                              : slot.booking?.customer_name || 'Sudah dipesan'}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {clashWarning && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs sm:text-sm flex items-center gap-3"
                    >
                      <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
                      <div>
                        <div className="font-bold">Slot {clashWarning.hour} sudah terisi ({clashWarning.service}).</div>
                        {clashWarning.nextFreeHour != null && (
                          <div className="text-[11px] mt-0.5">
                            Pilihan terdekat: pukul {formatHour(clashWarning.nextFreeHour)}.
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="space-y-3 text-xs sm:text-sm">
                    <h3 className="font-heading font-bold text-base text-[#1a2029]">
                      Pilih Jam Mulai
                    </h3>
                    <p className="text-slate-500">
                      Slot yang tersedia untuk {urlDate} — layanan {urlService === 'serbaguna' ? 'Gedung Serbaguna' : 'Futsal'}.
                    </p>
                  </div>
                </>
              )}
            </div>

            {/* Right: Booking Form */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 sm:p-6">
              {createdBooking ? (
                <div className="space-y-4">
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-center">
                    <CheckCircle2 className="w-8 h-8 text-emerald-700 mx-auto mb-2" />
                    <h3 className="font-heading font-bold text-base text-[#1a2029]">
                      Pesanan Berhasil Dibuat
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 mt-1">
                      Kode booking Anda:<br />
                      <span className="font-mono font-bold text-[#006115]">
                        {createdBooking.booking.booking_code}
                      </span>
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      <Link
                        to={`/qris?q=${encodeURIComponent(createdBooking.booking.booking_code)}`}
                        className="px-4 py-2 rounded-full bg-[#00a223] text-white text-xs font-bold hover:bg-[#006115] transition-colors"
                      >
                        Bayar QRIS Sekarang →
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleCopyBookingCode(createdBooking.booking.booking_code)}
                        className="px-3.5 py-2 rounded-full bg-white border border-slate-200 text-xs font-bold text-[#1a2029] hover:bg-slate-50 transition-colors cursor-pointer inline-flex items-center gap-1"
                      >
                        {copiedCode ? <Check className="w-3.5 h-3.5 text-[#00a223]" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedCode ? 'Tersalin' : 'Salin Kode'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleResetForNewBooking}
                        className="px-3.5 py-2 rounded-full bg-white border border-slate-200 text-[#1a2029] text-xs font-bold hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        Pesan Lagi
                      </button>
                    </div>
                  </div>
                  <div className="text-xs text-slate-500 text-center">
                    Total: <span className="font-bold text-[#1a2029] tabular-nums">{formatRupiah(createdBooking.booking.total_price)}</span>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleBookingSubmit} className="space-y-4">
                  <div>
                    <label htmlFor="booking-customer-name" className="block text-xs font-bold text-slate-700 mb-1.5">
                      Nama Pemesan
                    </label>
                    <input
                      id="booking-customer-name"
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Nama lengkap Anda"
                      className="w-full bg-[#f2f4f7] border border-slate-200 rounded-lg pl-3 pr-3 py-2.5 text-xs sm:text-sm text-[#1a2029] focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  <div>
                    <label htmlFor="booking-phone" className="block text-xs font-bold text-slate-700 mb-1.5">
                      Nomor WhatsApp
                    </label>
                    <input
                      id="booking-phone"
                      type="tel"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="Contoh: 081234567890"
                      className={`w-full rounded-lg pl-3 pr-3 py-2.5 text-xs sm:text-sm text-[#1a2029] focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 ${
                        phoneTouched && !phoneIsValid ? 'border-red-500' : 'border-slate-200 bg-[#f2f4f7]'
                      }`}
                    />
                    {phoneTouched && !phoneIsValid && (
                      <p className="text-[11px] text-red-600 mt-1">
                        Gunakan nomor HP Indonesia yang valid (08... atau +62...).
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="booking-start-hour" className="block text-xs font-bold text-slate-700 mb-1.5">
                      Jam Mulai
                    </label>
                    <select
                      id="booking-start-hour"
                      value={startHour}
                      onChange={(e) => setStartHour(parseInt(e.target.value, 10))}
                      className="w-full bg-[#f2f4f7] border border-slate-200 rounded-lg px-3 py-2.5 text-xs sm:text-sm text-[#1a2029] focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 tabular-nums"
                    >
                      {(scheduleData?.slots || Array.from({ length: 18 }, (_, i) => ({ hour: i + 6, isAvailable: true }))).map(
                        (s) => (
                          <option key={s.hour} value={s.hour} disabled={!s.isAvailable}>
                            {formatHour(s.hour)} WIB {!s.isAvailable ? '(Terisi)' : ''}
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="booking-duration" className="block text-xs font-bold text-slate-700 mb-1.5">
                      Durasi Sewa
                    </label>
                    <select
                      id="booking-duration"
                      value={duration}
                      onChange={(e) => setDuration(parseInt(e.target.value, 10))}
                      className="w-full bg-[#f2f4f7] border border-slate-200 rounded-lg px-3 py-2.5 text-xs sm:text-sm text-[#1a2029] focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    >
                      {durationOptions.map((opt) => (
                        <option
                          key={opt.duration}
                          value={opt.duration}
                          disabled={!opt.isAvailable}
                        >
                          {opt.label}
                          {opt.isAvailable ? '' : ` (bentrok pukul ${formatHour(opt.conflictHour)})`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="booking-notes" className="block text-xs font-bold text-slate-700 mb-1.5">
                      Catatan <span className="text-zinc-400 font-normal">(Opsional)</span>
                    </label>
                    <input
                      id="booking-notes"
                      type="text"
                      value={eventNotes}
                      onChange={(e) => setEventNotes(e.target.value)}
                      placeholder="Contoh: Sparing rutin / butuh sound system"
                      className="w-full bg-[#f2f4f7] border border-slate-200 rounded-lg pl-3 pr-3 py-2.5 text-xs sm:text-sm text-[#1a2029] focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  <div className="pt-4 border-t border-slate-200 space-y-2">
                    <div className="flex items-center justify-between text-xs text-zinc-600">
                      <span>Layanan &amp; Jam</span>
                      <span className="font-semibold text-zinc-900 tabular-nums">
                        {urlService === 'serbaguna' ? 'Gedung Serbaguna' : 'Futsal'} ·{' '}
                        {formatHourRange(startHour, duration)}
                      </span>
                    </div>

                    {preview.breakdown.map((item) => (
                      <div
                        key={item.hour}
                        className="flex items-center justify-between text-xs text-zinc-500"
                      >
                        <span>{item.time} ({item.label})</span>
                        <span className="tabular-nums">{formatRupiah(item.rate)}</span>
                      </div>
                    ))}

                    <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                      <span className="text-sm font-bold text-zinc-900">Total Bayar</span>
                      <span className="font-heading text-xl font-bold text-emerald-800 tabular-nums">
                        {formatRupiah(preview.total)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting || !selectedDurationValid || !phoneIsValid || !customerName.trim()}
                    className={`w-full py-3 px-4 rounded-md text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer ${
                      isSubmitting || !selectedDurationValid || !phoneIsValid || !customerName.trim()
                        ? 'bg-slate-400'
                        : 'bg-emerald-700 hover:bg-emerald-800'
                    }`}
                  >
                    {isSubmitting ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Memproses Pesanan...</span>
                      </>
                    ) : (
                      <span>Buat Pesanan</span>
                    )}
                  </button>

                  {bookingError && (
                    <div role="alert" className="mt-3 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs sm:text-sm flex items-center gap-3">
                      <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
                      <span>{bookingError}</span>
                    </div>
                  )}
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
