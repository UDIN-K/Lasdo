import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, LogOut, CalendarCheck, Mail } from 'lucide-react';
import { account } from '../services/appwrite';

const PROVIDER_LABELS = {
  github: 'GitHub',
  google: 'Google',
  discord: 'Discord',
  email: 'Email',
};

/**
 * Mini dashboard untuk user yang login via OAuth (Google/Discord/GitHub).
 * Guard: tanpa sesi Appwrite aktif, user dilempar ke /masuk sebelum UI render.
 */
export default function DashboardPage() {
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
      <div className="min-h-screen bg-gradient-to-br from-[#006115] via-[#006a18] to-[#005212] flex flex-col items-center justify-center px-4">
        <RefreshCw className="w-7 h-7 animate-spin text-white/80" />
      </div>
    );
  }

  if (!user) return null;

  const displayName = user.name || user.email || 'Pengguna';

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#006115] via-[#006a18] to-[#005212] text-white flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="text-center mb-7">
          <h1 className="font-heading text-2xl font-extrabold tracking-tight">Dashboard</h1>
          <p className="text-xs text-emerald-100/90 mt-1.5">lasdofutsal</p>
        </div>

        <div className="bg-white text-[#1a2029] rounded-3xl p-6 sm:p-7 shadow-2xl">
          <div className="flex items-center gap-3 mb-5">
            <span className="w-11 h-11 rounded-full bg-[#00a223] text-white font-heading font-extrabold flex items-center justify-center shrink-0">
              {displayName.charAt(0).toUpperCase()}
            </span>
            <div>
              <p className="font-heading text-sm font-extrabold">Halo, {displayName}!</p>
              <p className="text-xs text-slate-500">Kamu sudah masuk.</p>
            </div>
          </div>

          <dl className="space-y-3 text-xs">
            <div className="flex items-center gap-2.5">
              <Mail className="w-4 h-4 text-slate-400 shrink-0" />
              <dt className="sr-only">Email</dt>
              <dd className="text-slate-700 break-all">{user.email || '-'}</dd>
            </div>
            <div className="flex items-center gap-2.5">
              <CalendarCheck className="w-4 h-4 text-slate-400 shrink-0" />
              <dt className="sr-only">Metode login</dt>
              <dd className="text-slate-700">
                Metode login: {PROVIDER_LABELS[provider] || provider || '-'}
              </dd>
            </div>
          </dl>

          <div className="mt-6 space-y-2.5">
            <Link
              to="/"
              className="w-full h-11 rounded-xl bg-[#00a223] hover:bg-[#006115] text-white font-extrabold text-sm flex items-center justify-center transition-colors"
            >
              Lanjut booking lapangan
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="w-full h-11 rounded-xl bg-[#f2f4f7] hover:bg-slate-200/70 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 text-sm font-bold text-rose-600 transition-colors cursor-pointer"
            >
              {signingOut ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Keluar...</span>
                </>
              ) : (
                <>
                  <LogOut className="w-4 h-4" />
                  <span>Keluar</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}