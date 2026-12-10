import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  ClipboardList,
  TrendingUp,
  Tags,
  RefreshCw,
  LogOut,
  Eye,
  EyeOff,
  WifiOff,
} from 'lucide-react';
import {
  adminLogin,
  fetchAdminBookings,
  updateAdminBookingStatus,
} from '../services/api';
import BookingSheet from './BookingSheet';
import { TodayScreen, BookingsScreen, PredictionScreen, PricingScreen } from './Screens';
import { ErrorNote, Spinner, needsAction, toDateStr } from './ui';

const TOKEN_KEY = 'lasdo_admin_token';
const POLL_MS = 45000;

const TABS = [
  { id: 'today', label: 'Hari ini', Icon: CalendarDays },
  { id: 'bookings', label: 'Pesanan', Icon: ClipboardList },
  { id: 'forecast', label: 'Prediksi', Icon: TrendingUp },
  { id: 'pricing', label: 'Tarif', Icon: Tags },
];

// Pasang manifest & ikon hanya saat halaman admin dibuka, supaya situs
// pelanggan tidak ikut menawarkan "Pasang aplikasi" dengan start_url admin.
function usePwaSetup() {
  useEffect(() => {
    const added = [];
    const add = (tag, attrs) => {
      const el = document.createElement(tag);
      Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
      document.head.appendChild(el);
      added.push(el);
    };
    add('link', { rel: 'manifest', href: '/manifest-admin.webmanifest' });
    add('link', { rel: 'apple-touch-icon', href: '/icons/apple-touch-icon.png' });
    add('meta', { name: 'theme-color', content: '#065f46' });
    add('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' });
    add('meta', { name: 'mobile-web-app-capable', content: 'yes' });
    add('meta', { name: 'apple-mobile-web-app-title', content: 'Lasdo Admin' });
    const prevTitle = document.title;
    document.title = 'Lasdo Admin';

    if ('serviceWorker' in navigator && import.meta.env.PROD) {
      navigator.serviceWorker.register('/sw-admin.js', { scope: '/admin/' }).catch(() => {});
    }
    return () => {
      added.forEach((el) => el.remove());
      document.title = prevTitle;
    };
  }, []);
}

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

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
                className="absolute top-0 right-0 grid h-12 w-12 place-items-center text-slate-500"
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
            className="flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-white text-base font-bold text-emerald-900 disabled:opacity-50"
          >
            {busy && <Spinner />} Masuk
          </button>
        </form>
      </div>
    </main>
  );
}

export default function MobileAdmin() {
  usePwaSetup();
  const online = useOnline();

  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [tab, setTab] = useState('today');
  const [bookings, setBookings] = useState([]);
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

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setBookings([]);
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
        setLastSync(new Date());
        setLoadError(null);
      } catch (err) {
        if (err.status === 401) {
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

  // Muat ulang berkala hanya saat aplikasi terlihat dan tidak sedang menyimpan.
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
      if (patch.booking_status === 'Dibatalkan' || patch.booking_status === 'Selesai') setOpenId(null);
    } catch (err) {
      if (err.status === 401) return logout();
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
        <div>
          <h1 className="font-heading text-lg font-extrabold leading-tight">{title}</h1>
          <p className="text-xs text-emerald-200">
            {lastSync
              ? `Diperbarui ${lastSync.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`
              : 'Lasdo Family Futsal'}
          </p>
        </div>
        <div className="flex">
          <button
            type="button"
            onClick={() => load()}
            aria-label="Muat ulang"
            className="grid h-12 w-12 place-items-center rounded-full active:bg-emerald-800"
          >
            <RefreshCw size={20} className={loading ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={logout}
            aria-label="Keluar"
            className="grid h-12 w-12 place-items-center rounded-full active:bg-emerald-800"
          >
            <LogOut size={20} />
          </button>
        </div>
      </header>

      {!online && (
        <p className="flex items-center gap-2 bg-slate-800 px-4 py-2 text-sm text-white" role="status">
          <WifiOff size={16} /> Tidak ada internet. Data yang tampil bisa sudah berubah.
        </p>
      )}

      <main className="flex-1 pb-28">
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
            {tab === 'forecast' && <PredictionScreen />}
            {tab === 'pricing' && <PricingScreen onToast={showToast} />}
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
        <ul className="mx-auto grid max-w-xl grid-cols-4">
          {TABS.map(({ id, label, Icon }) => {
            const on = tab === id;
            return (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => setTab(id)}
                  aria-current={on ? 'page' : undefined}
                  className={`relative flex min-h-16 w-full flex-col items-center justify-center gap-0.5 text-xs font-semibold ${
                    on ? 'text-emerald-800' : 'text-slate-500'
                  }`}
                >
                  <span className={`grid h-7 w-14 place-items-center rounded-full ${on ? 'bg-emerald-100' : ''}`}>
                    <Icon size={20} />
                  </span>
                  {label}
                  {id === 'bookings' && actionCount > 0 && (
                    <span className="absolute top-1.5 right-[22%] grid h-5 min-w-5 place-items-center rounded-full bg-amber-500 px-1 font-mono text-[11px] font-bold text-white">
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
        onClose={() => setOpenId(null)}
        onUpdate={handleUpdate}
      />
    </div>
  );
}
