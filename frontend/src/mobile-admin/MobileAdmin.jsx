import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  ClipboardList,
  TrendingUp,
  BarChart3,
  Tags,
  RefreshCw,
  LogOut,
  Eye,
  EyeOff,
  WifiOff,
  Download,
  ArrowLeft,
  RotateCw,
} from 'lucide-react';
import {
  adminLogin,
  fetchAdminBookings,
  updateAdminBookingStatus,
} from '../services/api';
import {
  clearPrivatePwaCache,
  useOnlineStatus,
  usePwaInstall,
  usePwaUpdate,
} from '../utils/pwa';
import BookingSheet from './BookingSheet';
import {
  TodayScreen,
  BookingsScreen,
  PredictionScreen,
  AnalyticsScreen,
  PricingScreen,
} from './Screens';
import { ErrorNote, Spinner, needsAction, toDateStr } from './ui';

const TOKEN_KEY = 'lasdo_admin_token';
const POLL_MS = 45000;

const TABS = [
  { id: 'today', label: 'Hari ini', Icon: CalendarDays },
  { id: 'bookings', label: 'Pesanan', Icon: ClipboardList },
  { id: 'forecast', label: 'Prediksi', Icon: TrendingUp },
  { id: 'analytics', label: 'Analitik', Icon: BarChart3 },
  { id: 'pricing', label: 'Tarif', Icon: Tags },
];

function LoginView({ onLoggedIn }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const data = await adminLogin(username.trim(), password);
      localStorage.setItem(TOKEN_KEY, data.token);
      onLoggedIn(data.token);
    } catch (err) {
      setError(err.message || 'Login gagal.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-dvh flex-col justify-center bg-emerald-900 px-6 py-10 text-white">
      <div className="mx-auto w-full max-w-sm">
        <img src="/icons/icon-192.png" alt="" width="56" height="56" className="rounded-2xl" />
        <h1 className="mt-5 font-heading text-3xl font-extrabold">Lasdo Admin</h1>
        <p className="mt-1 text-emerald-100">Masuk untuk mengelola pesanan lapangan.</p>

        <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
          <label className="block">
            <span className="text-sm font-semibold">Username</span>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              className="mt-1 h-12 w-full rounded-xl bg-white px-4 text-base text-slate-900"
            />
          </label>
          <label className="block">
            <span className="text-sm font-semibold">Password</span>
            <span className="relative mt-1 block">
              <input
                type={show ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                className="h-12 w-full rounded-xl bg-white pr-12 pl-4 text-base text-slate-900"
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                aria-label={show ? 'Sembunyikan password' : 'Tampilkan password'}
                className="absolute top-0 right-0 grid h-12 w-12 place-items-center text-slate-500 cursor-pointer"
              >
                {show ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </span>
          </label>

          {error && (
            <p role="alert" className="rounded-lg bg-red-100 px-3 py-2 text-sm font-medium text-red-900">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy || username.trim().length < 3 || password.length < 6}
            className="flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-white text-base font-bold text-emerald-900 disabled:opacity-50 cursor-pointer"
          >
            {busy && <Spinner />} Masuk
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between text-xs text-emerald-100">
          <Link to="/" className="inline-flex items-center gap-1.5 hover:text-white">
            <ArrowLeft size={14} /> Halaman Customer
          </Link>
          <Link to="/admin" className="hover:text-white underline underline-offset-2">
            Versi Desktop
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function MobileAdmin() {
  const online = useOnlineStatus();
  const { updateAvailable, applyUpdate } = usePwaUpdate();
  const { canInstall, promptInstall } = usePwaInstall();

  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [tab, setTab] = useState('today');
  const [bookings, setBookings] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [lastSync, setLastSync] = useState(null);
  const [selectedDate, setSelectedDate] = useState(() => toDateStr(new Date()));
  const [filter, setFilter] = useState('action');
  const [openId, setOpenId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const busyRef = useRef(null);
  busyRef.current = busyId;

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Lasdo Admin — Lasdo Family Futsal';
    return () => {
      document.title = prevTitle;
    };
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    clearPrivatePwaCache();
    setToken(null);
    setBookings([]);
    setMetrics(null);
    setOpenId(null);
  }, []);

  const showToast = useCallback((message, tone = 'ok') => {
    clearTimeout(toastTimer.current);
    setToast({ message, tone });
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (!token) return;
      if (!silent) setLoading(true);
      try {
        const data = await fetchAdminBookings({});
        setBookings(data.bookings || []);
        setMetrics(data.metrics || null);
        setLastSync(new Date());
        setLoadError(null);
      } catch (err) {
        if (err.status === 401 || err.status === 403) {
          logout();
          return;
        }
        if (!silent) setLoadError(err.message || 'Gagal memuat pesanan.');
      } finally {
        setLoading(false);
      }
    },
    [token, logout]
  );

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!token) return undefined;
    const tick = () => {
      if (document.visibilityState === 'visible' && !busyRef.current) load({ silent: true });
    };
    const id = setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [token, load]);

  const handleUpdate = async (booking, patch) => {
    if (!online) {
      showToast('Tidak ada koneksi internet.', 'error');
      return;
    }
    setBusyId(booking.id);
    try {
      await updateAdminBookingStatus(booking.id, patch);
      await load({ silent: true });
      showToast(
        patch.booking_status === 'Dibatalkan'
          ? 'Pesanan dibatalkan'
          : patch.payment_status === 'Lunas' && booking.payment_status !== 'Lunas'
          ? 'Ditandai lunas'
          : 'Status diperbarui'
      );
      if (patch.booking_status === 'Dibatalkan' || patch.booking_status === 'Selesai') {
        setOpenId(null);
      }
    } catch (err) {
      if (err.status === 401 || err.status === 403) return logout();
      showToast(err.message || 'Gagal memperbarui pesanan.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const actionCount = useMemo(() => bookings.filter(needsAction).length, [bookings]);
  const openBooking = useMemo(
    () => bookings.find((b) => b.id === openId) || null,
    [bookings, openId]
  );

  if (!token) return <LoginView onLoggedIn={setToken} />;

  const title = TABS.find((t) => t.id === tab)?.label;

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 flex items-center justify-between bg-emerald-900 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 text-white">
        <div className="min-w-0">
          <h1 className="font-heading text-lg font-extrabold leading-tight truncate">{title}</h1>
          <p className="text-xs text-emerald-200 truncate">
            {lastSync
              ? `Diperbarui ${lastSync.toLocaleTimeString('id-ID', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}`
              : 'Lasdo Family Futsal'}
          </p>
        </div>
        <div className="flex items-center shrink-0">
          {canInstall && (
            <button
              type="button"
              onClick={promptInstall}
              aria-label="Pasang aplikasi"
              className="grid h-11 w-11 place-items-center rounded-full active:bg-emerald-800 cursor-pointer"
            >
              <Download size={19} />
            </button>
          )}
          <button
            type="button"
            onClick={() => load()}
            aria-label="Muat ulang"
            className="grid h-11 w-11 place-items-center rounded-full active:bg-emerald-800 cursor-pointer"
          >
            <RefreshCw size={19} className={loading ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={logout}
            aria-label="Keluar"
            className="grid h-11 w-11 place-items-center rounded-full active:bg-emerald-800 cursor-pointer"
          >
            <LogOut size={19} />
          </button>
        </div>
      </header>

      {!online && (
        <p className="flex items-center gap-2 bg-slate-800 px-4 py-2 text-sm text-white" role="status">
          <WifiOff size={16} className="shrink-0" />
          <span>Tidak ada internet. Data yang tampil bisa sudah berubah.</span>
        </p>
      )}

      {updateAvailable && (
        <div className="flex items-center justify-between gap-3 bg-emerald-800 px-4 py-2 text-xs text-white">
          <span>Versi aplikasi baru tersedia.</span>
          <button
            type="button"
            onClick={applyUpdate}
            className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-bold text-emerald-900 cursor-pointer"
          >
            <RotateCw size={13} /> Perbarui
          </button>
        </div>
      )}

      <main className="mx-auto w-full max-w-2xl flex-1 pb-28">
        {loadError && <ErrorNote message={loadError} onRetry={() => load()} />}

        {loading && bookings.length === 0 ? (
          <div className="grid h-72 place-items-center text-emerald-800">
            <Spinner className="h-8 w-8" />
          </div>
        ) : (
          <>
            {tab === 'today' && (
              <TodayScreen
                bookings={bookings}
                metrics={metrics}
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
                onOpen={(b) => setOpenId(b.id)}
                actionCount={actionCount}
                onShowAction={() => {
                  setFilter('action');
                  setTab('bookings');
                }}
              />
            )}
            {tab === 'bookings' && (
              <BookingsScreen
                bookings={bookings}
                filter={filter}
                onFilter={setFilter}
                onOpen={(b) => setOpenId(b.id)}
              />
            )}
            {tab === 'forecast' && <PredictionScreen online={online} />}
            {tab === 'analytics' && <AnalyticsScreen />}
            {tab === 'pricing' && <PricingScreen online={online} onToast={showToast} />}
          </>
        )}
      </main>

      {toast && (
        <div
          role="status"
          className={`fixed inset-x-4 bottom-24 z-[60] mx-auto max-w-sm rounded-xl px-4 py-3 text-center text-sm font-semibold shadow-lg ${
            toast.tone === 'error' ? 'bg-red-700 text-white' : 'bg-slate-900 text-white'
          }`}
        >
          {toast.message}
        </div>
      )}

      <nav
        aria-label="Menu admin"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="mx-auto grid max-w-2xl grid-cols-5">
          {TABS.map(({ id, label, Icon }) => {
            const on = tab === id;
            return (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => setTab(id)}
                  aria-current={on ? 'page' : undefined}
                  className={`relative flex min-h-16 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
                    on ? 'text-emerald-800' : 'text-slate-500'
                  }`}
                >
                  <span
                    className={`grid h-7 w-12 place-items-center rounded-full ${
                      on ? 'bg-emerald-100' : ''
                    }`}
                  >
                    <Icon size={19} />
                  </span>
                  <span className="truncate">{label}</span>
                  {id === 'bookings' && actionCount > 0 && (
                    <span className="absolute top-1.5 right-[18%] grid h-5 min-w-5 place-items-center rounded-full bg-amber-500 px-1 font-mono text-[11px] font-bold text-white">
                      {actionCount}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <BookingSheet
        booking={openBooking}
        busy={busyId !== null && busyId === openBooking?.id}
        online={online}
        onClose={() => setOpenId(null)}
        onUpdate={handleUpdate}
      />
    </div>
  );
}
