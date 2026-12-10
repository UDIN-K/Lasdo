import React from 'react';

export const BOOKING_STATUS = {
  'Menunggu Konfirmasi': {
    short: 'Menunggu',
    badge: 'bg-amber-100 text-amber-900',
    block: 'bg-amber-50 border-amber-400 text-amber-950',
  },
  Dikonfirmasi: {
    short: 'Dikonfirmasi',
    badge: 'bg-emerald-100 text-emerald-900',
    block: 'bg-emerald-50 border-emerald-600 text-emerald-950',
  },
  Selesai: {
    short: 'Selesai',
    badge: 'bg-slate-200 text-slate-800',
    block: 'bg-slate-100 border-slate-400 text-slate-800',
  },
  Dibatalkan: {
    short: 'Dibatalkan',
    badge: 'bg-red-100 text-red-900',
    block: 'bg-red-50 border-red-300 text-red-900',
  },
};

export function toDateStr(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseDateStr(str) {
  const [y, m, d] = String(str).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatLongDate(str) {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(parseDateStr(str));
}

export function formatShortDate(str) {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(parseDateStr(str));
}

export function hourLabel(h) {
  return `${String(h).padStart(2, '0')}:00`;
}

export function bookingEnd(b) {
  return Number(b.end_hour) || Number(b.start_hour) + (Number(b.duration) || 1);
}

export function serviceLabel(type) {
  return type === 'serbaguna' ? 'Gedung serbaguna' : 'Futsal';
}

// Pesanan yang menunggu tindakan pengelola: belum dikonfirmasi, atau belum
// dibayar dan masih berlaku (belum hangus, belum dibatalkan).
export function needsAction(b) {
  if (b.booking_status === 'Dibatalkan' || b.booking_status === 'Selesai') return false;
  if (b.payment_expired) return false;
  return b.booking_status === 'Menunggu Konfirmasi' || b.payment_status === 'Belum Bayar';
}

export function minutesLeft(b) {
  if (!b.payment_expires_at || b.payment_status !== 'Belum Bayar') return null;
  if (b.booking_status === 'Dibatalkan' || b.payment_expired) return null;
  const ms = Date.parse(b.payment_expires_at) - Date.now();
  return Math.max(0, Math.ceil(ms / 60000));
}

export function waLink(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return null;
  const intl = digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
  return `https://wa.me/${intl}`;
}

export function StatusBadge({ status }) {
  const s = BOOKING_STATUS[status] || BOOKING_STATUS['Menunggu Konfirmasi'];
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${s.badge}`}
    >
      {s.short}
    </span>
  );
}

export function PayBadge({ status }) {
  const paid = status === 'Lunas';
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${
        paid ? 'bg-emerald-700 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-300'
      }`}
    >
      {paid ? 'Lunas' : 'Belum bayar'}
    </span>
  );
}

export function Spinner({ className = 'h-5 w-5' }) {
  return (
    <span
      className={`inline-block animate-spin rounded-full border-2 border-current border-t-transparent ${className}`}
      role="status"
      aria-label="Memuat"
    />
  );
}

export function EmptyState({ title, hint, action }) {
  return (
    <div className="mx-4 my-10 rounded-2xl border border-dashed border-slate-300 px-5 py-8 text-center">
      <p className="font-heading text-lg font-bold text-slate-900">{title}</p>
      {hint && <p className="mt-1 text-sm text-slate-600">{hint}</p>}
      {action}
    </div>
  );
}

export function ErrorNote({ message, onRetry }) {
  return (
    <div
      role="alert"
      className="mx-4 my-4 flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
    >
      <span>{message}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 font-semibold underline underline-offset-2"
        >
          Coba lagi
        </button>
      )}
    </div>
  );
}
