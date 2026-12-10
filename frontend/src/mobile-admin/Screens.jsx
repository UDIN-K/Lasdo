import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  ChevronRight,
  Save,
  AlertTriangle,
  MessageSquareText,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import {
  classifyIntent,
  fetchAnalytics,
  fetchCrowdPrediction,
  fetchPricing,
  updatePricing,
} from '../services/api';
import { formatRupiah, formatHourRange } from '../utils/bookingHelpers';
import {
  BOOKING_STATUS,
  StatusBadge,
  PayBadge,
  Spinner,
  EmptyState,
  ErrorNote,
  bookingEnd,
  formatLongDate,
  formatShortDate,
  hourLabel,
  minutesLeft,
  needsAction,
  parseDateStr,
  toDateStr,
} from './ui';

/* ───────────────────────── Hari ini: dashboard & papan lapangan ───────────────────────── */

const FIRST_HOUR = 6;
const LAST_HOUR = 24;
const ROW_H = 60;

export function TodayScreen({
  bookings,
  metrics,
  selectedDate,
  onSelectDate,
  onOpen,
  onShowAction,
  actionCount,
}) {
  const today = toDateStr(new Date());
  const days = useMemo(() => {
    const base = new Date();
    return Array.from({ length: 14 }, (_, i) => {
      const d = new Date(base);
      d.setDate(base.getDate() + i - 2);
      return toDateStr(d);
    });
  }, []);

  const stripRef = useRef(null);
  useEffect(() => {
    const el = stripRef.current?.querySelector('[aria-current="date"]');
    el?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [selectedDate]);

  const dayBookings = useMemo(
    () =>
      bookings
        .filter((b) => b.date === selectedDate)
        .sort((a, b) => a.start_hour - b.start_hour),
    [bookings, selectedDate]
  );
  const active = dayBookings.filter((b) => b.booking_status !== 'Dibatalkan');
  const hoursUsed = active.reduce((s, b) => s + (Number(b.duration) || 0), 0);
  const income = active
    .filter((b) => b.payment_status === 'Lunas')
    .reduce((s, b) => s + (Number(b.total_price) || 0), 0);

  const now = new Date();
  const nowOffset = (now.getHours() + now.getMinutes() / 60 - FIRST_HOUR) * ROW_H;
  const showNow =
    selectedDate === today && nowOffset >= 0 && nowOffset <= (LAST_HOUR - FIRST_HOUR) * ROW_H;
  const hours = Array.from({ length: LAST_HOUR - FIRST_HOUR }, (_, i) => FIRST_HOUR + i);

  return (
    <div>
      {/* Ringkasan Keseluruhan */}
      {metrics && (
        <div className="mx-4 mt-3 grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
            <span className="block text-[11px] font-medium text-slate-500">Total Pesanan</span>
            <span className="mt-0.5 block font-mono text-lg font-bold text-slate-900">
              {metrics.totalBookings ?? bookings.length}
            </span>
          </div>
          <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
            <span className="block text-[11px] font-medium text-slate-500">Menunggu</span>
            <span className="mt-0.5 block font-mono text-lg font-bold text-amber-700">
              {metrics.pendingBookings ?? actionCount}
            </span>
          </div>
          <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
            <span className="block text-[11px] font-medium text-slate-500">Pendapatan</span>
            <span className="mt-0.5 block truncate font-mono text-sm font-bold text-emerald-700">
              {formatRupiah(metrics.totalRevenue || 0)}
            </span>
          </div>
        </div>
      )}

      {actionCount > 0 && (
        <button
          type="button"
          onClick={onShowAction}
          className="mx-4 mt-3 flex min-h-14 w-[calc(100%-2rem)] items-center justify-between rounded-xl bg-amber-100 px-4 text-left text-amber-950 active:bg-amber-200 cursor-pointer"
        >
          <span className="text-sm font-bold">
            {actionCount} pesanan menunggu tindakan kamu
          </span>
          <ChevronRight size={20} />
        </button>
      )}

      <div
        ref={stripRef}
        className="no-scrollbar mt-3 flex gap-2 overflow-x-auto px-4 pb-1"
        role="listbox"
        aria-label="Pilih tanggal"
      >
        {days.map((d) => {
          const on = d === selectedDate;
          const dt = parseDateStr(d);
          const hasBooking = bookings.some(
            (b) => b.date === d && b.booking_status !== 'Dibatalkan'
          );
          return (
            <button
              key={d}
              type="button"
              role="option"
              aria-selected={on}
              aria-current={on ? 'date' : undefined}
              onClick={() => onSelectDate(d)}
              className={`relative flex min-h-16 w-14 shrink-0 flex-col items-center justify-center rounded-xl cursor-pointer ${
                on ? 'bg-emerald-800 text-white' : 'bg-white text-slate-800 ring-1 ring-slate-200'
              }`}
            >
              <span
                className={`text-[11px] font-semibold ${on ? 'text-emerald-100' : 'text-slate-500'}`}
              >
                {d === today
                  ? 'Hari ini'
                  : new Intl.DateTimeFormat('id-ID', { weekday: 'short' }).format(dt)}
              </span>
              <span className="font-mono text-lg font-semibold">{dt.getDate()}</span>
              {hasBooking && (
                <span
                  className={`absolute bottom-1.5 h-1 w-1 rounded-full ${
                    on ? 'bg-emerald-200' : 'bg-emerald-700'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="px-4 pt-4">
        <h2 className="font-heading text-xl font-extrabold text-slate-900">
          {formatLongDate(selectedDate)}
        </h2>
        <p className="mt-0.5 text-sm text-slate-600">
          {active.length === 0
            ? 'Belum ada pesanan aktif'
            : `${active.length} pesanan · ${hoursUsed} jam terisi · ${formatRupiah(income)} sudah lunas`}
        </p>
      </div>

      <div className="relative mx-4 mt-3 mb-6 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
        <div className="relative" style={{ height: hours.length * ROW_H }}>
          {hours.map((h, i) => (
            <div
              key={h}
              className="absolute inset-x-0 flex border-t border-slate-100 first:border-t-0"
              style={{ top: i * ROW_H, height: ROW_H }}
            >
              <span className="w-14 shrink-0 pt-1.5 pl-3 font-mono text-xs font-medium text-slate-500">
                {hourLabel(h)}
              </span>
            </div>
          ))}

          {dayBookings
            .filter((b) => b.booking_status !== 'Dibatalkan')
            .map((b) => {
              const start = Math.max(Number(b.start_hour), FIRST_HOUR);
              const end = Math.min(bookingEnd(b), LAST_HOUR);
              const s = BOOKING_STATUS[b.booking_status] || BOOKING_STATUS['Menunggu Konfirmasi'];
              const left = minutesLeft(b);
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onOpen(b)}
                  className={`absolute right-2 left-16 overflow-hidden rounded-lg border-l-4 px-3 py-1.5 text-left active:brightness-95 cursor-pointer ${s.block}`}
                  style={{
                    top: (start - FIRST_HOUR) * ROW_H + 2,
                    height: Math.max(44, (end - start) * ROW_H - 4),
                  }}
                >
                  <span className="block truncate text-sm font-bold">{b.customer_name}</span>
                  <span className="block truncate text-xs">
                    <span className="font-mono">{formatHourRange(b.start_hour, b.duration)}</span>
                    {' · '}
                    {b.payment_status === 'Lunas'
                      ? 'Lunas'
                      : left !== null
                      ? `Belum bayar, sisa ${left} mnt`
                      : 'Belum bayar'}
                  </span>
                </button>
              );
            })}

          {showNow && (
            <div
              className="pointer-events-none absolute right-0 left-12 z-10 flex items-center"
              style={{ top: nowOffset }}
              aria-hidden="true"
            >
              <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
              <span className="h-px flex-1 bg-red-600" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────────── Daftar pesanan ───────────────────────────── */

const FILTERS = [
  { id: 'action', label: 'Perlu tindakan' },
  { id: 'all', label: 'Semua' },
  { id: 'Menunggu Konfirmasi', label: 'Menunggu' },
  { id: 'Dikonfirmasi', label: 'Dikonfirmasi' },
  { id: 'Selesai', label: 'Selesai' },
  { id: 'Dibatalkan', label: 'Dibatalkan' },
];

export function BookingsScreen({ bookings, filter, onFilter, onOpen }) {
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(30);

  useEffect(() => setLimit(30), [filter, query]);

  const counts = useMemo(() => {
    const c = { action: 0, all: bookings.length };
    bookings.forEach((b) => {
      if (needsAction(b)) c.action += 1;
      c[b.booking_status] = (c[b.booking_status] || 0) + 1;
    });
    return c;
  }, [bookings]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bookings.filter((b) => {
      if (filter === 'action' && !needsAction(b)) return false;
      if (filter !== 'action' && filter !== 'all' && b.booking_status !== filter) return false;
      if (!q) return true;
      return [b.booking_code, b.customer_name, b.phone_number]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [bookings, filter, query]);

  return (
    <div>
      <div className="sticky top-0 z-20 bg-slate-50 px-4 pt-3 pb-2">
        <label className="relative block">
          <span className="sr-only">Cari pesanan</span>
          <Search
            size={18}
            className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            inputMode="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama, kode, atau nomor HP"
            className="h-12 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-10 text-base placeholder:text-slate-400"
          />
        </label>
        <div className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1">
          {FILTERS.map((f) => {
            const on = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={on}
                onClick={() => onFilter(f.id)}
                className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold cursor-pointer ${
                  on ? 'bg-emerald-800 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-300'
                }`}
              >
                {f.label}
                <span className={`font-mono text-xs ${on ? 'text-emerald-200' : 'text-slate-400'}`}>
                  {counts[f.id] || 0}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {list.length === 0 ? (
        <EmptyState
          title={filter === 'action' && !query ? 'Semua pesanan sudah beres' : 'Tidak ada pesanan'}
          hint={
            query
              ? 'Coba kata kunci lain atau ganti filter.'
              : filter === 'action'
              ? 'Tidak ada pesanan yang menunggu konfirmasi atau pembayaran.'
              : 'Belum ada pesanan dengan status ini.'
          }
        />
      ) : (
        <ul className="space-y-2 px-4 pb-6">
          {list.slice(0, limit).map((b) => {
            const left = minutesLeft(b);
            return (
              <li key={b.id}>
                <button
                  type="button"
                  onClick={() => onOpen(b)}
                  className="w-full rounded-2xl bg-white p-4 text-left ring-1 ring-slate-200 active:bg-slate-50 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-heading text-base font-bold text-slate-900">
                        {b.customer_name}
                      </p>
                      <p className="mt-0.5 font-mono text-xs text-slate-500">{b.booking_code}</p>
                    </div>
                    <p className="shrink-0 font-mono text-sm font-semibold text-slate-900">
                      {formatRupiah(b.total_price)}
                    </p>
                  </div>
                  <p className="mt-2 text-sm text-slate-700">
                    {formatShortDate(b.date)} ·{' '}
                    <span className="font-mono">{formatHourRange(b.start_hour, b.duration)}</span>
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <StatusBadge status={b.booking_status} />
                    <PayBadge status={b.payment_status} />
                    {left !== null && (
                      <span
                        className={`text-xs font-semibold ${
                          left <= 10 ? 'text-red-700' : 'text-amber-800'
                        }`}
                      >
                        sisa {left} mnt
                      </span>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
          {list.length > limit && (
            <li>
              <button
                type="button"
                onClick={() => setLimit((n) => n + 30)}
                className="min-h-12 w-full rounded-xl text-sm font-semibold text-emerald-800 cursor-pointer"
              >
                Tampilkan {Math.min(30, list.length - limit)} lagi
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

/* ───────────────────────────── Prediksi keramaian & Intent AI ───────────────────────────── */

const LEVEL_BAR = (pct) =>
  pct >= 80 ? 'bg-red-600' : pct >= 60 ? 'bg-amber-500' : pct >= 40 ? 'bg-sky-600' : 'bg-slate-300';

export function PredictionScreen({ online = true }) {
  const [date, setDate] = useState(() => toDateStr(new Date()));
  const [data, setData] = useState(null);
  const [week, setWeek] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Intent Classification state
  const [intentInput, setIntentInput] = useState(
    'Berapa harga sewa aula serbaguna untuk acara pernikahan?'
  );
  const [intentResult, setIntentResult] = useState(null);
  const [intentBusy, setIntentBusy] = useState(false);
  const [intentError, setIntentError] = useState(null);

  const load = async (d) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCrowdPrediction(d);
      setData(res);
      setWeek((prev) => (prev.length ? prev : (res.dailyForecast || []).slice(0, 7)));
    } catch (e) {
      setError(e.message || 'Gagal memuat prediksi.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(date);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  const handleClassify = async (e) => {
    e.preventDefault();
    if (!intentInput.trim() || !online) return;
    setIntentBusy(true);
    setIntentError(null);
    try {
      const res = await classifyIntent(intentInput.trim());
      setIntentResult(res);
    } catch (err) {
      setIntentError(err.message || 'Gagal mengklasifikasikan pesan.');
    } finally {
      setIntentBusy(false);
    }
  };

  const maxHours = Math.max(10, ...week.map((d) => Number(d.prediksi_jam_tersewa) || 0));
  const hourly = Array.isArray(data?.predictions) ? data.predictions : [];
  const peak = hourly.reduce(
    (best, h) => (!best || h.scorePercent > best.scorePercent ? h : best),
    null
  );
  const fromMl = data?.source && data.source !== 'local_fallback';

  return (
    <div className="px-4 pt-4 pb-6 space-y-4">
      <div>
        <h2 className="font-heading text-xl font-extrabold text-slate-900">Prediksi keramaian</h2>
        <p className="mt-1 flex items-start gap-1.5 text-sm text-slate-600">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" />
          <span>
            {fromMl ? 'Dari model machine learning tim, ' : 'Perkiraan sederhana, '}
            dilatih dari data simulasi karena catatan asli belum tersedia. Pakai sebagai gambaran, bukan angka pasti.
          </span>
        </p>
      </div>

      {error && <ErrorNote message={error} onRetry={() => load(date)} />}

      <section className="rounded-2xl bg-white p-4 ring-1 ring-slate-200" aria-label="Prediksi 7 hari">
        <h3 className="font-heading text-base font-bold text-slate-900">
          Jam tersewa, 7 hari ke depan
        </h3>
        {week.length === 0 && loading ? (
          <div className="grid h-40 place-items-center text-emerald-800">
            <Spinner className="h-6 w-6" />
          </div>
        ) : (
          <ul className="mt-3 space-y-1.5">
            {week.map((d) => {
              const on = d.tanggal === date;
              const hrs = Number(d.prediksi_jam_tersewa) || 0;
              const special = d.is_weekend === 1 || d.is_libur_nasional === 1;
              return (
                <li key={d.tanggal}>
                  <button
                    type="button"
                    onClick={() => setDate(d.tanggal)}
                    aria-pressed={on}
                    className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left cursor-pointer ${
                      on ? 'bg-emerald-50 ring-1 ring-emerald-600' : ''
                    }`}
                  >
                    <span className="w-16 shrink-0 text-xs font-semibold text-slate-700">
                      {formatShortDate(d.tanggal)}
                    </span>
                    <span className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <span
                        className={`block h-full rounded-full ${
                          special ? 'bg-emerald-700' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${Math.min(100, (hrs / maxHours) * 100)}%` }}
                      />
                    </span>
                    <span className="w-12 shrink-0 text-right font-mono text-sm font-semibold">
                      {hrs.toFixed(hrs % 1 ? 1 : 0)} jam
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-2 text-xs text-slate-500">
          Batang lebih gelap: akhir pekan atau libur nasional.
        </p>
      </section>

      <section className="rounded-2xl bg-white p-4 ring-1 ring-slate-200" aria-label="Prediksi per jam">
        <div className="flex items-center justify-between">
          <h3 className="font-heading text-base font-bold text-slate-900">
            {formatLongDate(date)}
          </h3>
          {loading && <Spinner className="h-4 w-4 text-emerald-800" />}
        </div>
        {data?.holiday?.isHoliday && (
          <p className="mt-1 text-sm font-medium text-emerald-800">
            Libur nasional{data.holiday.name ? `: ${data.holiday.name}` : ''}
          </p>
        )}
        {peak && (
          <p className="mt-1 text-sm text-slate-700">
            Paling ramai sekitar{' '}
            <span className="font-mono font-semibold">{hourLabel(peak.hour)}</span> (
            {peak.scorePercent}%)
          </p>
        )}
        <ul className="mt-3 space-y-1">
          {hourly.map((h) => (
            <li key={h.hour} className="flex items-center gap-3">
              <span className="w-12 shrink-0 font-mono text-xs text-slate-500">
                {hourLabel(h.hour)}
              </span>
              <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                <span
                  className={`block h-full rounded-full ${LEVEL_BAR(h.scorePercent)}`}
                  style={{ width: `${h.scorePercent}%` }}
                />
              </span>
              <span className="w-14 shrink-0 text-right font-mono text-xs font-semibold">
                {h.isBooked ? 'terisi' : `${h.scorePercent}%`}
              </span>
            </li>
          ))}
        </ul>
        {peak?.recommendation && (
          <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
            {peak.recommendation}
          </p>
        )}
      </section>

      {/* Klasifikasi Intent AI */}
      <section className="rounded-2xl bg-white p-4 ring-1 ring-slate-200" aria-label="Klasifikasi Intent AI">
        <div className="flex items-center gap-2">
          <MessageSquareText size={18} className="text-emerald-700 shrink-0" />
          <h3 className="font-heading text-base font-bold text-slate-900">
            Uji Klasifikasi Intent Pesan
          </h3>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Deteksi maksud pertanyaan pelanggan secara otomatis untuk membantu respons cepat.
        </p>
        <form onSubmit={handleClassify} className="mt-3 space-y-2.5">
          <textarea
            rows={2}
            value={intentInput}
            onChange={(e) => setIntentInput(e.target.value)}
            placeholder="Tulis pesan pelanggan..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
          <button
            type="submit"
            disabled={intentBusy || !intentInput.trim() || !online}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 text-sm font-bold text-white disabled:bg-slate-300 disabled:text-slate-500 cursor-pointer"
          >
            {intentBusy ? <Spinner className="h-4 w-4" /> : <Sparkles size={16} />}
            <span>Klasifikasikan Pesan</span>
          </button>
        </form>
        {intentError && <p className="mt-2 text-xs font-semibold text-red-700">{intentError}</p>}
        {intentResult && (
          <div className="mt-3 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-950 ring-1 ring-emerald-200 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold">Intent: {intentResult.intent}</span>
              <span className="font-mono font-semibold text-emerald-800">
                {Math.round((intentResult.confidence || 0) * 100)}%
              </span>
            </div>
            {intentResult.suggestedAction && (
              <p className="text-emerald-900">{intentResult.suggestedAction}</p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

/* ───────────────────────────── Analitik Data ───────────────────────────── */

export function AnalyticsScreen() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAnalytics();
      setData(res);
    } catch (e) {
      setError(e.message || 'Gagal memuat analitik.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading && !data) {
    return (
      <div className="grid h-60 place-items-center text-emerald-800">
        <Spinner className="h-7 w-7" />
      </div>
    );
  }

  return (
    <div className="px-4 pt-4 pb-6 space-y-4">
      <div>
        <h2 className="font-heading text-xl font-extrabold text-slate-900">Analisis Data</h2>
        <p className="mt-1 text-sm text-slate-600">
          Ringkasan okupansi mingguan &amp; rekomendasi operasional.
        </p>
      </div>

      {error && <ErrorNote message={error} onRetry={load} />}

      <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
        <AlertCircle size={16} className="mt-0.5 shrink-0 text-amber-700" />
        <div>
          <strong className="block font-bold">Catatan Data Simulasi MVP</strong>
          <span className="text-amber-900">
            Statistik mingguan disimulasikan dari observasi lapangan untuk membantu perencanaan promosi dan jadwal.
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl bg-white p-3.5 ring-1 ring-slate-200">
          <span className="block text-xs font-medium text-slate-500">Rata-rata Okupansi</span>
          <span className="mt-1 block font-heading text-2xl font-extrabold text-slate-900 tabular-nums">
            {data?.kpis?.averageWeeklyOccupancy || '61.2%'}
          </span>
        </div>
        <div className="rounded-2xl bg-white p-3.5 ring-1 ring-slate-200">
          <span className="block text-xs font-medium text-emerald-700">Porsi Futsal</span>
          <span className="mt-1 block font-heading text-2xl font-extrabold text-emerald-700 tabular-nums">
            {data?.kpis?.futsalSharePercent || 78.5}%
          </span>
        </div>
        <div className="rounded-2xl bg-white p-3.5 ring-1 ring-slate-200">
          <span className="block text-xs font-medium text-slate-600">Porsi Serbaguna</span>
          <span className="mt-1 block font-heading text-2xl font-extrabold text-slate-800 tabular-nums">
            {data?.kpis?.serbagunaSharePercent || 21.5}%
          </span>
        </div>
        <div className="rounded-2xl bg-white p-3.5 ring-1 ring-slate-200">
          <span className="block text-xs font-medium text-amber-700">Lonjakan Libur</span>
          <span className="mt-1 block font-heading text-2xl font-extrabold text-amber-700 tabular-nums">
            {data?.kpis?.holidayDemandSpike || '+42.3%'}
          </span>
        </div>
      </div>

      <section className="rounded-2xl bg-white p-4 ring-1 ring-slate-200 space-y-3">
        <div>
          <h3 className="font-heading text-base font-bold text-slate-900">
            Distribusi Okupansi Mingguan
          </h3>
          <p className="text-xs text-slate-500">
            Persentase jam terisi (06:00–24:00 WIB) per hari.
          </p>
        </div>

        <div className="space-y-3">
          {data?.weeklyDistribution?.map((item) => (
            <div key={item.day} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                <span className="text-slate-800">{item.day}</span>
                <span className="font-mono text-slate-600 tabular-nums">
                  {item.occupancyRate.toFixed(1)}% · F {item.futsalHours}j · S {item.serbagunaHours}j
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  style={{ width: `${item.occupancyRate}%` }}
                  className={`h-full rounded-full ${
                    item.occupancyRate > 80
                      ? 'bg-red-500'
                      : item.occupancyRate > 50
                      ? 'bg-emerald-600'
                      : 'bg-sky-500'
                  }`}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {Array.isArray(data?.businessInsights) && data.businessInsights.length > 0 && (
        <section className="rounded-2xl bg-white p-4 ring-1 ring-slate-200 space-y-3">
          <h3 className="font-heading text-base font-bold text-slate-900">
            Temuan Strategis
          </h3>
          <div className="divide-y divide-slate-100">
            {data.businessInsights.map((item) => (
              <div key={item.id} className="py-3 first:pt-0 last:pb-0 space-y-1 text-xs">
                <p className="font-bold text-slate-900">{item.question || item.title}</p>
                <p className="text-slate-600 leading-relaxed">{item.finding || item.insight || item.description}</p>
                {item.recommendation && (
                  <p className="text-emerald-800 font-medium leading-relaxed">
                    Rekomendasi: {item.recommendation}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/* ───────────────────────────────── Tarif ───────────────────────────────── */

const PRICE_FIELDS = [
  { key: 'futsal_day', label: 'Futsal siang', hint: 'Per jam, hari kerja sebelum jam malam' },
  { key: 'futsal_night_weekend', label: 'Futsal malam dan akhir pekan', hint: 'Per jam' },
  { key: 'serbaguna', label: 'Gedung serbaguna', hint: 'Per jam' },
];

export function PricingScreen({ online = true, onToast }) {
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState({ futsal_day: '', futsal_night_weekend: '', serbaguna: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmSave, setConfirmSave] = useState(false);
  const [error, setError] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const p = await fetchPricing();
      setSaved(p);
      setForm({
        futsal_day: String(p.futsal_day),
        futsal_night_weekend: String(p.futsal_night_weekend),
        serbaguna: String(p.serbaguna),
      });
    } catch (e) {
      setError(e.message || 'Gagal memuat tarif.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const values = PRICE_FIELDS.map((f) => parseInt(form[f.key], 10));
  const valid = values.every((v) => Number.isInteger(v) && v > 0);
  const dirty = saved && PRICE_FIELDS.some((f, i) => values[i] !== Number(saved[f.key]));

  const save = async () => {
    if (!online) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await updatePricing({
        futsal_day: values[0],
        futsal_night_weekend: values[1],
        serbaguna: values[2],
      });
      setSaved(updated);
      setConfirmSave(false);
      onToast('Tarif disimpan');
    } catch (e) {
      setError(e.message || 'Gagal menyimpan tarif.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="grid h-60 place-items-center text-emerald-800">
        <Spinner className="h-7 w-7" />
      </div>
    );
  }

  return (
    <div className="px-4 pt-4 pb-6">
      <h2 className="font-heading text-xl font-extrabold text-slate-900">Tarif sewa</h2>
      <p className="mt-1 text-sm text-slate-600">
        Perubahan hanya berlaku untuk pesanan baru. Pesanan lama tetap memakai harga saat dipesan.
      </p>
      {error && <ErrorNote message={error} onRetry={saved ? undefined : load} />}

      <div className="mt-4 space-y-3">
        {PRICE_FIELDS.map((f) => (
          <label key={f.key} className="block rounded-2xl bg-white p-4 ring-1 ring-slate-200">
            <span className="block text-sm font-bold text-slate-900">{f.label}</span>
            <span className="block text-xs text-slate-500">{f.hint}</span>
            <span className="mt-2 flex items-center gap-2 rounded-xl border border-slate-300 px-3 focus-within:border-emerald-700">
              <span className="font-mono text-sm text-slate-500">Rp</span>
              <input
                type="text"
                inputMode="numeric"
                value={form[f.key] ? Number(form[f.key]).toLocaleString('id-ID') : ''}
                onChange={(e) => {
                  setConfirmSave(false);
                  setForm((prev) => ({
                    ...prev,
                    [f.key]: e.target.value.replace(/\D/g, '').slice(0, 8),
                  }));
                }}
                className="h-12 w-full bg-transparent font-mono text-lg font-semibold outline-none"
                aria-label={`${f.label}, rupiah per jam`}
              />
            </span>
          </label>
        ))}
      </div>

      {!confirmSave ? (
        <button
          type="button"
          onClick={() => setConfirmSave(true)}
          disabled={!dirty || !valid || saving || !online}
          className="mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 text-base font-bold text-white disabled:bg-slate-300 disabled:text-slate-500 cursor-pointer"
        >
          <Save size={20} /> Simpan tarif
        </button>
      ) : (
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 space-y-2.5">
          <p className="text-sm font-semibold text-emerald-950">
            Konfirmasi perubahan tarif untuk pesanan baru?
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setConfirmSave(false)}
              disabled={saving}
              className="min-h-12 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={save}
              disabled={saving || !online}
              className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-700 text-sm font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              {saving ? <Spinner className="h-4 w-4" /> : <Save size={16} />} Ya, Simpan
            </button>
          </div>
        </div>
      )}
      {!valid && (
        <p className="mt-2 text-sm text-red-700">Semua tarif harus diisi dan lebih dari nol.</p>
      )}
      {!online && (
        <p className="mt-2 text-xs text-slate-600">
          Perubahan tarif dinonaktifkan saat offline.
        </p>
      )}
    </div>
  );
}
