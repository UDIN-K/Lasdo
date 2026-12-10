import React, { useEffect, useState } from 'react';
import { X, Phone, MessageCircle, CheckCircle2, Ban, Flag } from 'lucide-react';
import { formatRupiah, formatHourRange } from '../utils/bookingHelpers';
import {
  StatusBadge,
  PayBadge,
  Spinner,
  formatLongDate,
  minutesLeft,
  serviceLabel,
  waLink,
} from './ui';

function Row({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="text-right text-sm font-semibold text-slate-900">{children}</dd>
    </div>
  );
}

export default function BookingSheet({ booking, busy, online = true, onClose, onUpdate }) {
  const [confirmCancel, setConfirmCancel] = useState(false);

  useEffect(() => {
    setConfirmCancel(false);
  }, [booking?.id]);

  useEffect(() => {
    if (!booking) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [booking, onClose]);

  if (!booking) return null;

  const b = booking;
  const wa = waLink(b.phone_number);
  const left = minutesLeft(b);
  const closed = b.booking_status === 'Dibatalkan';
  const canConfirm = b.booking_status === 'Menunggu Konfirmasi';
  const canMarkPaid = b.payment_status === 'Belum Bayar' && !closed;
  const canFinish = b.booking_status === 'Dikonfirmasi';
  const actionsDisabled = busy || !online;

  const act = (patch) =>
    onUpdate(b, { booking_status: b.booking_status, payment_status: b.payment_status, ...patch });

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true">
      <button
        type="button"
        aria-label="Tutup detail"
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/50"
      />
      <div className="relative max-h-[88dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between bg-white px-5 pt-4 pb-3 border-b border-slate-100">
          <div>
            <p className="font-mono text-sm font-semibold text-emerald-800">{b.booking_code}</p>
            <div className="mt-1 flex gap-1.5">
              <StatusBadge status={b.booking_status} />
              <PayBadge status={b.payment_status} />
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="grid h-11 w-11 place-items-center rounded-full bg-slate-100 text-slate-700 cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        <div className="px-5 pt-3">
          <h2 className="font-heading text-2xl font-extrabold text-slate-900">
            {b.customer_name}
          </h2>

          {left !== null && (
            <p
              className={`mt-2 rounded-lg px-3 py-2 text-sm font-medium ${
                left <= 10 ? 'bg-red-50 text-red-900' : 'bg-amber-50 text-amber-900'
              }`}
            >
              Batas bayar {left} menit lagi. Setelah itu pesanan batal otomatis.
            </p>
          )}

          {!online && (
            <p className="mt-2 rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700">
              Kamu sedang offline. Perubahan status pesanan membutuhkan koneksi internet.
            </p>
          )}

          <dl className="mt-3 divide-y divide-slate-100">
            <Row label="Tanggal">{formatLongDate(b.date)}</Row>
            <Row label="Jam">
              <span className="font-mono">{formatHourRange(b.start_hour, b.duration)}</span>
              <span className="block text-xs font-medium text-slate-500">
                {b.duration} jam · {serviceLabel(b.service_type)}
              </span>
            </Row>
            <Row label="Total">
              {formatRupiah(b.total_price)}
              <span className="block text-xs font-medium text-slate-500">
                {formatRupiah(b.locked_price_per_hour)}/jam, harga terkunci
              </span>
            </Row>
            <Row label="Metode bayar">{b.payment_method || 'QRIS'}</Row>
            {b.event_notes ? <Row label="Catatan">{b.event_notes}</Row> : null}
          </dl>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <a
              href={`tel:${b.phone_number}`}
              className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-800"
            >
              <Phone size={18} /> Telepon
            </a>
            {wa && (
              <a
                href={wa}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-800"
              >
                <MessageCircle size={18} /> WhatsApp
              </a>
            )}
          </div>

          <div className="mt-5 space-y-2">
            {canMarkPaid && (
              <button
                type="button"
                disabled={actionsDisabled}
                onClick={() => act({ payment_status: 'Lunas' })}
                className="flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 text-base font-bold text-white active:bg-emerald-800 disabled:opacity-50 cursor-pointer"
              >
                {busy ? <Spinner /> : <CheckCircle2 size={20} />} Tandai lunas
              </button>
            )}
            {canConfirm && (
              <button
                type="button"
                disabled={actionsDisabled}
                onClick={() => act({ booking_status: 'Dikonfirmasi' })}
                className={`flex min-h-14 w-full items-center justify-center gap-2 rounded-xl text-base font-bold disabled:opacity-50 cursor-pointer ${
                  canMarkPaid
                    ? 'border border-emerald-700 text-emerald-800'
                    : 'bg-emerald-700 text-white'
                }`}
              >
                <CheckCircle2 size={20} /> Konfirmasi jadwal
              </button>
            )}
            {canFinish && (
              <button
                type="button"
                disabled={actionsDisabled}
                onClick={() => act({ booking_status: 'Selesai' })}
                className="flex min-h-14 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 text-base font-bold text-slate-800 disabled:opacity-50 cursor-pointer"
              >
                <Flag size={20} /> Tandai selesai
              </button>
            )}
            {!closed && b.booking_status !== 'Selesai' && (
              <button
                type="button"
                disabled={actionsDisabled}
                onClick={() => {
                  if (!confirmCancel) return setConfirmCancel(true);
                  act({ booking_status: 'Dibatalkan' });
                }}
                className={`flex min-h-14 w-full items-center justify-center gap-2 rounded-xl text-base font-bold disabled:opacity-50 cursor-pointer ${
                  confirmCancel ? 'bg-red-700 text-white' : 'border border-red-300 text-red-800'
                }`}
              >
                <Ban size={20} />
                {confirmCancel ? 'Ya, batalkan pesanan ini' : 'Batalkan pesanan'}
              </button>
            )}
            {confirmCancel && (
              <button
                type="button"
                onClick={() => setConfirmCancel(false)}
                className="min-h-11 w-full text-sm font-semibold text-slate-600 cursor-pointer"
              >
                Tidak jadi
              </button>
            )}
            {closed && (
              <p className="py-2 text-center text-sm text-slate-500">
                Pesanan ini sudah dibatalkan, slotnya kembali kosong.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
