import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams, useLocation } from 'react-router-dom';
import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Copy,
  Check,
  RefreshCw,
  QrCode,
  Landmark,
  Mail,
  X,
} from 'lucide-react';
import { fetchSchedule, createBooking } from '../services/api';
import {
  BANK_TRANSFER_INFO,
  buildQuickDates,
  computePreviewPrice,
  formatHour,
  formatHourRange,
  formatRupiah,
  getDurationOptions,
  isSlotInSelectedRange,
  isValidEmail,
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
  const { pathname } = useLocation();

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
  const [mobileBookingOpen, setMobileBookingOpen] = useState(false);

  // Tutup popup portal mobile otomatis saat pindah route (karena tab keep-alive tidak unmount)
  useEffect(() => {
    if (pathname !== '/pesan') {
      setMobileBookingOpen(false);
    }
  }, [pathname]);

  const [customerName, setCustomerName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [customerEmail, setCustomerEmail] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);
  const [startHour, setStartHour] = useState(urlHour ? parseInt(urlHour, 10) : 19);
  const [duration, setDuration] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState('QRIS');
  const [eventNotes, setEventNotes] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState(null);
  const [createdBooking, setCreatedBooking] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedVa, setCopiedVa] = useState(false);
  const [showEmailPreview, setShowEmailPreview] = useState(false);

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
    setCreatedBooking(null);
    setShowEmailPreview(false);
    setSearchParams({ date: dateStr, service: urlService, hour: '' }, { replace: true });
  };

  const handleServiceChange = (svc) => {
    setCreatedBooking(null);
    setShowEmailPreview(false);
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

    setCreatedBooking(null);
    setShowEmailPreview(false);
    setClashWarning(null);
    setBookingError(null);
    setStartHour(slot.hour);
    setSearchParams(
      { date: urlDate, service: urlService, hour: String(slot.hour) },
      { replace: true }
    );
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileBookingOpen(true);
    }
  };

  const phoneIsValid = !phoneNumber || isValidIndonesianPhone(phoneNumber);
  const emailIsValid = !customerEmail || isValidEmail(customerEmail);
  const selectedDurationValid = durationOptions.find((d) => d.duration === duration)?.isAvailable ?? true;

  const handleBookingSubmit = async (e) => {
    e.preventDefault();
    setPhoneTouched(true);
    setEmailTouched(true);
    setBookingError(null);

    if (!isValidIndonesianPhone(phoneNumber)) {
      setBookingError('Masukkan nomor WhatsApp Indonesia yang valid (contoh: 081234567890).');
      return;
    }

    if (!isValidEmail(customerEmail)) {
      setBookingError('Masukkan alamat email yang valid (contoh: nama@email.com).');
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
        customer_email: customerEmail.trim(),
        date: urlDate,
        start_hour: startHour,
        duration,
        service_type: urlService,
        payment_method: paymentMethod,
        event_notes: eventNotes,
      });

      setCreatedBooking(res.data);
      setShowEmailPreview(false);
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
    setCustomerEmail('');
    setEmailTouched(false);
    setPaymentMethod('QRIS');
    setEventNotes('');
    setBookingError(null);
    setShowEmailPreview(false);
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

  const handleCopyAccount = (value) => {
    navigator.clipboard.writeText(value);
    setCopiedVa(true);
    setTimeout(() => setCopiedVa(false), 2000);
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
              <div className="grid grid-cols-3 md:flex md:items-center gap-1.5 pb-1 lg:pb-0">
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
                className="inline-flex w-fit self-start lg:self-auto p-0.5 rounded-xl bg-[#f2f4f7] border border-slate-200"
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
                  <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
                    <h3 className="font-heading font-bold text-sm sm:text-base text-[#1a2029]">
                      Pilih Slot Jam ({scheduleData?.operationalHours || '06:00 - 24:00 WIB'})
                    </h3>
                    <div className="flex items-center gap-2">
                      {duration > 1 && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#e7f7ec] border border-[#00a223]/40 text-[#006115] text-[11px] font-bold tabular-nums">
                          Terpilih: {formatHourRange(startHour, duration)} ({duration} jam)
                        </span>
                      )}
                      <span className="text-xs text-slate-500 tabular-nums">
                        {scheduleData?.availableSlotsCount ?? 0} dari {scheduleData?.totalSlots ?? 18} kosong
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-3 gap-2 sm:gap-2.5">
                    {(scheduleData?.slots || []).map((slot) => {
                      const isAvailable = slot.isAvailable;
                      const isStartSlot = isAvailable && startHour === slot.hour;
                      const isSelected =
                        isAvailable && isSlotInSelectedRange(slot.hour, startHour, duration);
                      const isContinuationSlot = isSelected && !isStartSlot;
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
                              : isStartSlot
                              ? 'bg-[#006115] border-[#006115] text-white shadow-sm ring-2 ring-[#00a223]/30'
                              : isContinuationSlot
                              ? 'bg-[#0b7a22] border-[#006115] text-white shadow-sm'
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
                              {!isAvailable
                                ? 'Terisi'
                                : isStartSlot
                                ? duration > 1
                                  ? 'Jam Mulai'
                                  : 'Dipilih'
                                : isContinuationSlot
                                ? 'Terpilih'
                                : 'Kosong'}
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

                  <div className="lg:hidden pt-1">
                    <div className="rounded-2xl bg-white border border-slate-200/90 p-3.5 shadow-sm flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-slate-500">
                          {createdBooking ? 'Pesanan Terakhir Dibuat' : 'Slot Dipilih'}
                        </div>
                        <div className="font-heading font-extrabold text-sm text-[#1a2029] tabular-nums truncate">
                          {createdBooking
                            ? createdBooking.booking.booking_code
                            : `${formatHourRange(startHour, duration)} · ${formatRupiah(preview.total)}`}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setMobileBookingOpen(true)}
                        className="px-4 py-2.5 rounded-full bg-[#006115] hover:bg-[#004d10] text-white text-xs font-extrabold shadow-xs shrink-0 cursor-pointer"
                      >
                        {createdBooking ? 'Lihat Detail' : 'Lanjut Pesan'}
                      </button>
                    </div>
                  </div>

                  <div className="hidden lg:block space-y-3 text-xs sm:text-sm">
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

            {/* Right: Booking Form (Desktop inline, Mobile Bottom-Sheet Popup via Portal z-[60]) */}
            {(() => {
              const bookingFormContent = createdBooking ? (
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

                    <div className="mt-3 rounded-lg bg-white border border-emerald-200/80 p-3 text-left text-xs space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">Metode Pembayaran</span>
                        <span className="font-bold text-[#1a2029]">
                          {createdBooking.booking.payment_method || paymentMethod}
                        </span>
                      </div>
                      {(createdBooking.booking.payment_method || paymentMethod) === 'Transfer Bank' && (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500">Bank Tujuan</span>
                            <span className="font-bold text-[#1a2029]">
                              {BANK_TRANSFER_INFO.bankName} (a.n. {BANK_TRANSFER_INFO.accountHolder})
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500">No. Rekening</span>
                            <button
                              type="button"
                              onClick={() => handleCopyAccount(BANK_TRANSFER_INFO.accountNumber)}
                              className="inline-flex items-center gap-1 font-mono font-bold text-[#006115] hover:underline cursor-pointer"
                            >
                              <span>{BANK_TRANSFER_INFO.accountNumber}</span>
                              {copiedVa ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            </button>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500">No. Virtual Account</span>
                            <span className="font-mono font-bold text-[#1a2029]">
                              {createdBooking.booking.virtual_account_number || BANK_TRANSFER_INFO.virtualAccount}
                            </span>
                          </div>
                        </>
                      )}
                    </div>

                    {createdBooking.booking.customer_email && (
                      <div className="mt-3 rounded-lg bg-white border border-slate-200 p-2.5 text-left text-[11px] text-slate-600 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Mail className="w-3.5 h-3.5 text-[#00a223] shrink-0" />
                          <span className="truncate">
                            {createdBooking.emailNotification?.sent
                              ? `Email konfirmasi terkirim ke ${createdBooking.booking.customer_email}`
                              : `Email konfirmasi disiapkan untuk ${createdBooking.booking.customer_email}`}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowEmailPreview((prev) => !prev)}
                          className="font-bold text-[#006115] hover:underline shrink-0 cursor-pointer"
                        >
                          {showEmailPreview ? 'Tutup' : 'Pratinjau'}
                        </button>
                      </div>
                    )}

                    {showEmailPreview && (
                      <div className="mt-3 rounded-xl border border-slate-200 bg-white p-4 text-left text-xs text-[#222222] shadow-xs space-y-2.5">
                        <div className="font-bold text-sm text-[#222222]">Pemesanan Berhasil</div>
                        <p className="text-[#333333]">Halo {createdBooking.booking.customer_name},</p>
                        <p className="text-[#333333]">
                          Terima kasih anda telah menyelesaikan transaksi di Lasdo Family Futsal. Pembayaran menggunakan{' '}
                          {createdBooking.booking.payment_method || paymentMethod} telah berhasil.
                        </p>
                        <p className="text-[#333333]">Berikut detail pembayaranmu:</p>
                        <div className="rounded-xl border border-[#e5e5e5] bg-white p-3 shadow-xs space-y-1.5">
                          <div className="grid grid-cols-12 gap-2">
                            <span className="col-span-5 font-bold text-black">ID Transaksi</span>
                            <span className="col-span-7 text-[#222222] font-mono">
                              {createdBooking.booking.booking_code}
                            </span>
                          </div>
                          <div className="grid grid-cols-12 gap-2">
                            <span className="col-span-5 font-bold text-black">Total Bayar</span>
                            <span className="col-span-7 font-bold text-black tabular-nums">
                              {formatRupiah(createdBooking.booking.total_price)}
                            </span>
                          </div>
                          <div className="grid grid-cols-12 gap-2">
                            <span className="col-span-5 text-[#222222]">Metode Pembayaran</span>
                            <span className="col-span-7 font-bold text-black">
                              {createdBooking.booking.payment_method || paymentMethod}
                            </span>
                          </div>
                          <div className="grid grid-cols-12 gap-2">
                            <span className="col-span-5 text-[#222222]">No. Virtual Account</span>
                            <span className="col-span-7 text-[#222222] font-mono">
                              {(createdBooking.booking.payment_method || paymentMethod) === 'Transfer Bank'
                                ? `${createdBooking.booking.virtual_account_number || BANK_TRANSFER_INFO.virtualAccount} (${BANK_TRANSFER_INFO.bankName})`
                                : '-'}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      <Link
                        to={`/qris?q=${encodeURIComponent(createdBooking.booking.booking_code)}`}
                        onClick={() => setMobileBookingOpen(false)}
                        className="px-4 py-2 rounded-full bg-[#00a223] text-white text-xs font-bold hover:bg-[#006115] transition-colors"
                      >
                        {(createdBooking.booking.payment_method || paymentMethod) === 'Transfer Bank'
                          ? 'Bayar Transfer Sekarang →'
                          : 'Bayar QRIS Sekarang →'}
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
                      className={`w-full rounded-lg pl-3 pr-3 py-2.5 text-xs sm:text-sm text-[#1a2029] border focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 ${
                        phoneTouched && !phoneIsValid ? 'border-red-500 bg-red-50/40' : 'border-slate-200 bg-[#f2f4f7]'
                      }`}
                    />
                    {phoneTouched && !phoneIsValid && (
                      <p className="text-[11px] text-red-600 mt-1">
                        Gunakan nomor HP Indonesia yang valid (08... atau +62...).
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="booking-email" className="block text-xs font-bold text-slate-700 mb-1.5">
                      Email
                    </label>
                    <input
                      id="booking-email"
                      type="email"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      onBlur={() => setEmailTouched(true)}
                      placeholder="Contoh: nama@email.com"
                      className={`w-full rounded-lg pl-3 pr-3 py-2.5 text-xs sm:text-sm text-[#1a2029] border focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 ${
                        emailTouched && !emailIsValid ? 'border-red-500 bg-red-50/40' : 'border-slate-200 bg-[#f2f4f7]'
                      }`}
                    />
                    {emailTouched && !emailIsValid && (
                      <p className="text-[11px] text-red-600 mt-1">
                        Masukkan alamat email yang valid (contoh: nama@email.com).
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
                    <span className="block text-xs font-bold text-slate-700 mb-1.5">
                      Metode Pembayaran
                    </span>
                    <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Metode Pembayaran">
                      <button
                        type="button"
                        role="radio"
                        aria-checked={paymentMethod === 'QRIS'}
                        onClick={() => setPaymentMethod('QRIS')}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                          paymentMethod === 'QRIS'
                            ? 'bg-[#e7f7ec] border-2 border-[#00a223] text-[#006115]'
                            : 'bg-[#f2f4f7] border-slate-200 text-[#1a2029] hover:border-slate-300'
                        }`}
                      >
                        <QrCode className={`w-4 h-4 mt-0.5 shrink-0 ${paymentMethod === 'QRIS' ? 'text-[#00a223]' : 'text-slate-500'}`} />
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold leading-tight">QRIS</div>
                          <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                            Scan e-wallet &amp; m-banking
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        role="radio"
                        aria-checked={paymentMethod === 'Transfer Bank'}
                        onClick={() => setPaymentMethod('Transfer Bank')}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                          paymentMethod === 'Transfer Bank'
                            ? 'bg-[#e7f7ec] border-2 border-[#00a223] text-[#006115]'
                            : 'bg-[#f2f4f7] border-slate-200 text-[#1a2029] hover:border-slate-300'
                        }`}
                      >
                        <Landmark className={`w-4 h-4 mt-0.5 shrink-0 ${paymentMethod === 'Transfer Bank' ? 'text-[#00a223]' : 'text-slate-500'}`} />
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold leading-tight">Transfer Bank</div>
                          <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                            Transfer ke nomor bank
                          </div>
                        </div>
                      </button>
                    </div>
                    {paymentMethod === 'Transfer Bank' && (
                      <div className="mt-2 rounded-lg bg-[#f2f4f7] border border-slate-200 px-3 py-2 text-[11px] text-slate-600">
                        Tujuan: <strong className="text-[#1a2029]">Bank {BANK_TRANSFER_INFO.bankName}</strong> · Rek.{' '}
                        <strong className="font-mono text-[#1a2029]">{BANK_TRANSFER_INFO.accountNumber}</strong> a.n.{' '}
                        {BANK_TRANSFER_INFO.accountHolder}
                      </div>
                    )}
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
                    disabled={isSubmitting || !selectedDurationValid || !phoneIsValid || !emailIsValid || !customerName.trim()}
                    className={`w-full py-3 px-4 rounded-md text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer ${
                      isSubmitting || !selectedDurationValid || !phoneIsValid || !emailIsValid || !customerName.trim()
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
              );

              return (
                <>
                  {/* Desktop: original inline right-side booking form untouched */}
                  <div className="hidden lg:block lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 sm:p-6">
                    {bookingFormContent}
                  </div>

                  {/* Mobile: Bottom-Sheet Popup via Portal z-[60] (above bottom navbar & chat) */}
                  {mobileBookingOpen &&
                    typeof document !== 'undefined' &&
                    createPortal(
                      <div
                        className="lg:hidden fixed inset-0 z-[60] bg-black/55 backdrop-blur-[1px] flex items-end pt-16"
                        role="dialog"
                        aria-modal="true"
                        aria-label="Form Pemesanan Lasdo Family Futsal"
                        onClick={() => setMobileBookingOpen(false)}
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
                                {createdBooking ? 'Detail Pesanan Anda' : 'Form Pemesanan'}
                              </h3>
                              <p className="text-[11px] text-slate-500 tabular-nums">
                                {urlDate} · {formatHourRange(startHour, duration)} ({urlService === 'serbaguna' ? 'Gedung Serbaguna' : 'Futsal'})
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setMobileBookingOpen(false)}
                              aria-label="Tutup form pemesanan"
                              className="w-8 h-8 rounded-full bg-[#f2f4f7] text-slate-600 flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                          <div className="p-4 pb-[max(1.75rem,env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain">
                            {bookingFormContent}
                          </div>
                        </div>
                      </div>,
                      document.body
                    )}
                </>
              );
            })()}
          </div>
        </div>
      </div>
    </section>
  );
}
