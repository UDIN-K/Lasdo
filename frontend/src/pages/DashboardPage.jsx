import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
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
  ChevronDown,
  Loader2,
  Save,
  X,
} from 'lucide-react';
import { account } from '../services/appwrite';
import { fetchProfile, updateProfile } from '../services/api';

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
  const [user, setUser] = useState(null);
  const [provider, setProvider] = useState('');
  const [checking, setChecking] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const [profile, setProfile] = useState(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSaved, setProfileSaved] = useState(false);
  const ran = useRef(false);
  const editRef = useRef(null);

  // Tutup dropdown edit profil kalau klik di luar / tekan Esc.
  useEffect(() => {
    if (!editOpen) return undefined;
    const handleClickOutside = (e) => {
      if (editRef.current && !editRef.current.contains(e.target)) {
        setEditOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setEditOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [editOpen]);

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

  const openEditProfile = async () => {
    setEditOpen(true);
    setProfileError('');
    setProfileSaved(false);
    setProfileLoading(true);
    // Isi cepat dari cache lokal, lalu segarkan dari server.
    const cached = (() => {
      try {
        return JSON.parse(localStorage.getItem('lasdo_customer') || 'null');
      } catch {
        return null;
      }
    })();
    setEditName((cached && cached.name) || user.name || '');
    setEditPhone((cached && cached.phone) || '');
    try {
      const fresh = await fetchProfile();
      setEditName(fresh.name || '');
      setEditPhone(fresh.phone || '');
    } catch (err) {
      // Tetap pakai data cache kalau server gagal (mis. sesi kedaluwarsa).
      setProfileError(err.message || 'Gagal memuat profil terbaru; memakai data tersimpan.');
    } finally {
      setProfileLoading(false);
    }
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileError('');
    setProfileSaved(false);
    try {
      const nextName = editName.trim();
      if (!nextName) {
        throw new Error('Nama tampilan tidak boleh kosong.');
      }
      const updated = await updateProfile({ name: nextName, phone: editPhone.trim() });
      const current = (() => {
        try {
          return JSON.parse(localStorage.getItem('lasdo_customer') || 'null') || {};
        } catch {
          return {};
        }
      })();
      const merged = { ...current, ...updated };
      localStorage.setItem('lasdo_customer', JSON.stringify(merged));
      setProfile(merged);
      window.dispatchEvent(new Event('lasdo:customer-updated'));
      setProfileSaved(true);
      window.setTimeout(() => {
        setEditOpen(false);
        setProfileSaved(false);
      }, 900);
    } catch (err) {
      setProfileError(err.message || 'Gagal menyimpan perubahan.');
    } finally {
      setProfileSaving(false);
    }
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
  // (mis. login email) pakai huruf pertama email. Profil tersimpan menang.
  const displayName =
    (profile && profile.name) ||
    user.name ||
    (user.email ? user.email.charAt(0).toUpperCase() : 'Pengguna');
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
            {/* Dropdown Edit Profil — tidak pindah halaman */}
            <div className="relative shrink-0" ref={editRef}>
              <button
                type="button"
                onClick={openEditProfile}
                aria-expanded={editOpen}
                className="flex items-center gap-1 h-8 px-3.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <span>Edit Profil</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${editOpen ? 'rotate-180' : ''}`} />
              </button>

              {editOpen && (
                <div className="absolute right-0 top-full mt-2 w-[min(86vw,320px)] bg-white rounded-2xl border border-slate-200 shadow-2xl p-4 z-50 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-extrabold text-[#1a2029]">Edit Profil</p>
                    <button
                      type="button"
                      onClick={() => setEditOpen(false)}
                      aria-label="Tutup edit profil"
                      className="p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <form onSubmit={saveProfile} className="space-y-3">
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-1">
                        Nama tampilan
                      </label>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => {
                          setEditName(e.target.value);
                          setProfileSaved(false);
                        }}
                        maxLength={50}
                        required
                        disabled={profileLoading}
                        placeholder="Contoh: Syafri"
                        className="w-full h-9 px-3 rounded-lg bg-[#f6f7f9] border border-slate-200 text-xs font-semibold focus:border-[#00a223] focus:bg-white focus:outline-none transition-colors disabled:text-slate-400"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-1">
                        Nomor telepon (opsional)
                      </label>
                      <input
                        type="tel"
                        value={editPhone}
                        onChange={(e) => {
                          setEditPhone(e.target.value);
                          setProfileSaved(false);
                        }}
                        maxLength={20}
                        disabled={profileLoading}
                        placeholder="08xxxxxxxxxx"
                        className="w-full h-9 px-3 rounded-lg bg-[#f6f7f9] border border-slate-200 text-xs font-semibold focus:border-[#00a223] focus:bg-white focus:outline-none transition-colors disabled:text-slate-400"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-1">
                        Email (tidak bisa diubah)
                      </label>
                      <p className="text-xs font-semibold text-slate-500 truncate">{user.email || '-'}</p>
                    </div>

                    {profileLoading && (
                      <p className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Memuat profil...</span>
                      </p>
                    )}
                    {profileError && (
                      <p className="text-[11px] font-bold text-[#df2929] leading-snug">{profileError}</p>
                    )}
                    {profileSaved && (
                      <p className="text-[11px] font-bold text-[#006115] leading-snug">Profil tersimpan.</p>
                    )}

                    <button
                      type="submit"
                      disabled={profileSaving || profileLoading || !editName.trim()}
                      className="w-full h-9 rounded-full bg-[#00a223] hover:bg-[#006115] disabled:bg-slate-300 disabled:hover:bg-slate-300 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {profileSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      <span>{profileSaving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
                    </button>
                  </form>
                </div>
              )}
            </div>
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