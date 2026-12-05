import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  RefreshCw,
  LogOut,
  CalendarPlus,
  ClipboardList,
  Bell,
  HelpCircle,
  Mail,
  KeyRound,
  ChevronRight,
} from 'lucide-react';
import { account } from '../services/appwrite';

const PROVIDER_LABELS = {
  github: 'GitHub',
  google: 'Google',
  discord: 'Discord',
  email: 'Email',
};

const MONTHS_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

/**
 * Dashboard akun pelanggan — struktur mengikuti panel akun referensi:
 * kartu profil, kartu info abu-abu, kartu status member, CTA, daftar menu, log out.
 * Guard: tanpa sesi Appwrite aktif, user dilempar ke /masuk sebelum render.
 */
export default function DashboardPage() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [provider, setProvider] = useState('');
  const [checking, setChecking] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return undefined;
    ran.current = true;

    (async () => {
      try {
        const current = await account.get();
        setUser(current);
        try {
          const session = await account.getSession({ sessionId: 'current' });
          setProvider(session.provider || '');
        } catch {
          setProvider('');
        }
      } catch {
        window.location.replace('/masuk');
        return;
      }
      setChecking(false);
    })();

    return () => {};
  }, []);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await account.deleteSession({ sessionId: 'current' });
    } catch {
      // abaikan — sesi mungkin sudah habis
    }
    localStorage.removeItem('lasdo_customer_token');
    localStorage.removeItem('lasdo_customer');
    window.location.replace('/masuk');
  };

  if (checking) {
    return (
      <div className="min-h-screen bg-[#f6f7f9] flex flex-col items-center justify-center">
        <RefreshCw className="w-7 h-7 animate-spin text-[#00a223]" />
      </div>
    );
  }

  if (!user) return null;

  // Default: nama dari aplikasi OAuth (Google/Discord/GitHub); kalau kosong
  // (mis. login email) pakai huruf pertama email.
  const displayName =
    user.name || (user.email ? user.email.charAt(0).toUpperCase() : 'Pengguna');
  const memberSince = (() => {
    const raw = user.$createdAt || user.registration;
    if (!raw) return '-';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return '-';
    return `${MONTHS_ID[d.getMonth()]} ${d.getFullYear()}`;
  })();
  const providerLabel = PROVIDER_LABELS[provider] || provider || 'Email';
  const emailVerified = Boolean(user.emailVerified);

  return (
    <div className="min-h-screen bg-[#f6f7f9] text-[#1a2029] font-sans">
      <div className="max-w-md mx-auto px-4 py-8 space-y-3.5">
        {/* Kartu profil */}
        <div className="bg-white rounded-2xl p-5 shadow-sm">
          <div className="flex items-center gap-3.5">
            <span className="w-12 h-12 rounded-full bg-[#00a223] text-white font-heading font-extrabold text-lg flex items-center justify-center shrink-0">
              {displayName.charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-heading text-sm font-extrabold truncate">{displayName}</p>
              <p className="text-xs text-slate-500 truncate">{user.email || '-'}</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/?akun=edit')}
              className="shrink-0 h-8 px-3.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Edit Profil
            </button>
          </div>
        </div>

        {/* Kartu info akun */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-white rounded-2xl p-4 shadow-sm">
            <div className="flex items-center gap-2 text-[11px] text-slate-400 font-bold">
              <Mail className="w-3.5 h-3.5" />
              <span>Email</span>
            </div>
            <p className="text-xs font-bold mt-1.5">
              {emailVerified ? 'Terverifikasi' : 'Belum verifikasi'}
            </p>
          </div>
          <div className="bg-white rounded-2xl p-4 shadow-sm">
            <div className="flex items-center gap-2 text-[11px] text-slate-400 font-bold">
              <KeyRound className="w-3.5 h-3.5" />
              <span>Metode masuk</span>
            </div>
            <p className="text-xs font-bold mt-1.5">{providerLabel}</p>
          </div>
        </div>

        {/* Kartu status member */}
        <div className="bg-white rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 bg-[#e7f7ec] text-[#006115] text-[11px] font-bold px-2.5 py-1 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-[#00a223]" />
              Pelanggan
            </span>
            <Link
              to="/qris"
              className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#006115] hover:underline"
            >
              Cek pesanan <ChevronRight className="w-3 h-3" />
            </Link>
          </div>
          <p className="text-[11px] text-slate-500 mt-2.5">
            Member sejak {memberSince} · booking lapangan futsal & gedung serbaguna langsung dari HP.
          </p>
        </div>

        {/* CTA utama */}
        <Link
          to="/pesan"
          className="w-full h-12 rounded-2xl bg-[#00a223] hover:bg-[#006115] text-white font-extrabold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm"
        >
          <CalendarPlus className="w-4 h-4" />
          <span>Booking lapangan</span>
        </Link>

        {/* Daftar menu */}
        <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
          <Link
            to="/qris"
            className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-slate-50 transition-colors"
          >
            <ClipboardList className="w-4.5 h-4.5 text-slate-400" />
            <span className="flex-1 text-sm font-bold">Pesanan Saya</span>
            <ChevronRight className="w-4 h-4 text-slate-300" />
          </Link>
          <div className="border-t border-dashed border-slate-100" />
          <Link
            to="/"
            className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-slate-50 transition-colors"
          >
            <Bell className="w-4.5 h-4.5 text-slate-400" />
            <span className="flex-1 text-sm font-bold">Jadwal & Ketersediaan</span>
            <ChevronRight className="w-4 h-4 text-slate-300" />
          </Link>
          <div className="border-t border-dashed border-slate-100" />
          <Link
            to="/bantuan"
            className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-slate-50 transition-colors"
          >
            <HelpCircle className="w-4.5 h-4.5 text-slate-400" />
            <span className="flex-1 text-sm font-bold">Pusat Bantuan</span>
            <ChevronRight className="w-4 h-4 text-slate-300" />
          </Link>
        </div>

        {/* Log out */}
        <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {signingOut ? (
              <RefreshCw className="w-4.5 h-4.5 text-slate-400 animate-spin" />
            ) : (
              <LogOut className="w-4.5 h-4.5 text-slate-400" />
            )}
            <span className="flex-1 text-left text-sm font-bold text-rose-600">
              {signingOut ? 'Keluar...' : 'Log Out'}
            </span>
          </button>
        </div>

        <p className="text-center text-[11px] text-slate-400 pt-1">
          © 2026 Lasdo Family Futsal
        </p>
      </div>
    </div>
  );
}