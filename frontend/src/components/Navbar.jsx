import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Menu,
  X,
  Search,
  Bell,
  ShoppingCart,
  User,
  MoreHorizontal,
  Calendar,
  CreditCard,
  QrCode,
  ShieldCheck,
  Home,
  Trophy,
  Newspaper,
  HelpCircle,
} from 'lucide-react';

export default function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickCode, setQuickCode] = useState('');
  const location = useLocation();
  const isAdmin = location.pathname.startsWith('/admin');

  const goTo = (path) => {
    window.location.href = path;
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (!quickCode.trim()) {
      setMobileMenuOpen(false);
      return;
    }
    setMobileMenuOpen(false);
    window.location.href = `/qris?q=${encodeURIComponent(quickCode.trim())}`;
  };

  return (
    <>
      {/* Golrox-style Header Bar */}
      {!isAdmin && (
        <>
          {/* Main Header */}
          <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-sm">
            <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
              <div className="flex items-center justify-between gap-3 h-12">
                {/* Left: Logo + Wordmark */}
                <Link
                  to="/"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    goTo('/');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="flex items-center gap-2 shrink-0 cursor-pointer group"
                >
                  <span className="w-8 h-8 rounded-lg bg-[#00a223] text-white font-heading font-extrabold text-sm flex items-center justify-center shadow-xs group-hover:bg-[#006115] transition-colors">
                    L
                  </span>
                  <span className="font-heading font-bold text-base sm:text-lg tracking-tight text-[#1a2029] whitespace-nowrap">
                    Lasdo <span className="text-[#006115]">Futsal</span>
                  </span>
                </Link>

                {/* Center: Large Search Bar */}
                {!isAdmin && (
                  <form
                    onSubmit={handleSearchSubmit}
                    className="flex-1 max-w-3xl mx-4"
                  >
                    <div className="relative w-full">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={quickCode}
                        onChange={(e) => setQuickCode(e.target.value)}
                        placeholder="Cari kode booking (misal LFF-2611-001)..."
                        aria-label="Cari kode booking atau nomor WhatsApp"
                        className="w-full h-10 pl-10 pr-4 rounded-full bg-[#f2f4f7] border border-slate-200 text-sm text-[#1a2029] placeholder:text-slate-400 focus:bg-white focus:border-[#00a223] focus:outline-none transition-colors"
                      />
                    </div>
                  </form>
                )}

                {/* Right: Notification, Cart/Order, Profile */}
                <div className="flex items-center gap-2 shrink-0">
                  {/* Notification Bell */}
                  <button
                    type="button"
                    onClick={() => goTo('/pesan')}
                    className="relative p-2 text-slate-600 hover:bg-[#f2f4f7] hover:text-[#006115] rounded-full transition-colors cursor-pointer"
                    aria-label="Notifikasi"
                  >
                    <Bell className="w-5 h-5" />
                    <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center">
                      <span className="inline-flex h-[10px] w-[10px] items-center justify-center rounded-full bg-red-500 px-[2px] text-[7px] font-bold text-white shadow-[0_0_0_2px_rgba(255,255,255,0.6)] ring-[2px] ring-white">
                        5
                      </span>
                    </span>
                  </button>

                  {/* Cart / Order Icon */}
                  <button
                    type="button"
                    onClick={() => goTo('/qris')}
                    className="relative p-2 text-slate-600 hover:bg-[#f2f4f7] hover:text-[#006115] rounded-full transition-colors cursor-pointer"
                    aria-label="Pesanan Saya"
                  >
                    <ShoppingCart className="w-5 h-5" />
                  </button>

                  {/* Profile Dropdown */}
                  <div className="relative inline-block">
                    <button
                      type="button"
                      className="flex items-center gap-1.5 px-2 py-1 rounded-full border border-slate-200 bg-white hover:bg-[#f2f4f7] transition-colors cursor-pointer"
                      aria-label="Profil"
                    >
                      <span className="w-5 h-5 rounded-full border border-slate-200 bg-slate-100 text-[10px] font-bold text-[#1a2029] flex items-center justify-center">
                        ID
                      </span>
                      <MoreHorizontal className="w-3 h-3 text-slate-400 ml-0.5" />
                    </button>

                    {/* Dropdown Menu */}
                    <div className="absolute right-0 mt-2 w-48 bg-white border border-slate-200 rounded-lg shadow-lg py-2 hidden md:block group-hover:block">
                      <button
                        type="button"
                        onClick={() => goTo('/qris')}
                        className="flex w-full items-center gap-2 px-3 py-2 text-sm text-[#1a2029] hover:bg-[#f2f4f7] cursor-pointer"
                      >
                        <ShoppingCart className="w-4 h-4 text-slate-500" />
                        <span>Pesanan Saya</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => goTo('/admin')}
                        className="flex w-full items-center gap-2 px-3 py-2 text-sm text-[#1a2029] hover:bg-[#f2f4f7] cursor-pointer"
                      >
                        <ShieldCheck className="w-4 h-4 text-slate-500" />
                        <span>Portal Pengelola</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Secondary Nav Bar (Kategori, Paket Tarif, Pesan | Promo, Rating, Info, Pusat Bantuan) */}
              {!isAdmin && (
                <div className="flex items-center justify-between gap-1 px-2 pb-2 border-b border-slate-100">
                  <div className="flex-1 overflow-x-auto no-scrollbar">
                    <div className="flex items-center gap-1.5 min-w-max">
                      <button
                        type="button"
                        className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-[#f2f4f7] text-xs font-semibold text-slate-700 hover:bg-white transition-colors cursor-pointer shrink-0"
                      >
                        <span className="w-4 h-4 text-slate-600 shrink-0">📂</span>
                        <span className="whitespace-nowrap">Kategori</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => goTo('/pesan')}
                        className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-[#f2f4f7] text-xs font-semibold text-slate-700 hover:bg-white transition-colors cursor-pointer shrink-0"
                      >
                        <span className="w-4 h-4 text-slate-600 shrink-0">🎫</span>
                        <span className="whitespace-nowrap">Paket Tarif</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => goTo('/pesan')}
                        className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-[#f2f4f7] text-xs font-semibold text-slate-700 hover:bg-white transition-colors cursor-pointer shrink-0"
                      >
                        <span className="w-4 h-4 text-slate-600 shrink-0">📝</span>
                        <span className="whitespace-nowrap">Pesan</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      className="flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 bg-[#f2f4f7] text-xs font-semibold text-slate-700 hover:bg-white transition-colors cursor-pointer shrink-0"
                    >
                      <span className="w-4 h-4 text-emerald-600 shrink-0">🎁</span>
                      <span className="whitespace-nowrap text-[10px]">Promo</span>
                    </button>
                    <button
                      type="button"
                      className="flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 bg-[#f2f4f7] text-xs font-semibold text-slate-700 hover:bg-white transition-colors cursor-pointer shrink-0"
                    >
                      <span className="w-4 h-4 text-slate-600 shrink-0">⭐</span>
                      <span className="whitespace-nowrap text-[10px]">Penilaian</span>
                    </button>
                    <button
                      type="button"
                      className="flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 bg-[#f2f4f7] text-xs font-semibold text-slate-700 hover:bg-white transition-colors cursor-pointer shrink-0"
                    >
                      <span className="w-4 h-4 text-slate-600 shrink-0">📰</span>
                      <span className="whitespace-nowrap text-[10px]">Info</span>
                    </button>
                    <button
                      type="button"
                      className="flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 bg-[#f2f4f7] text-xs font-semibold text-slate-700 hover:bg-white transition-colors cursor-pointer shrink-0"
                    >
                      <span className="w-4 h-4 text-slate-600 shrink-0">❓</span>
                      <span className="whitespace-nowrap text-[10px]">Bantuan</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </header>

          {/* Announcement Strip (green, below header like Golrox) */}
          <div className="bg-[#e7f7ec] text-[#006115] text-xs sm:text-sm py-2.5 px-4 border-b border-[#bfe3c9]">
            <div className="max-w-7xl mx-auto flex items-center gap-3 text-center sm:text-left">
              <span className="w-4 h-4 text-[#00a223] shrink-0">📣</span>
              <span className="font-semibold">
                Upload &amp; bagikan pengalaman belanja kamu di Lasdo, raih bonus hingga 10.000 Robux!
              </span>
              <Link
                to="/pesan"
                className="ml-2 font-bold text-[#00a223] underline underline-offset-2 hover:text-[#006115] cursor-pointer"
              >
                Cek Sekarang →
              </Link>
            </div>
          </div>
        </>
      )}

      {/* Admin header (simplified) */}
      {isAdmin && (
        <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-sm">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-12">
            <div className="flex items-center justify-between">
              <Link
                to="/"
                onClick={() => {
                  setMobileMenuOpen(false);
                  goTo('/');
                }}
                className="flex items-center gap-2 shrink-0 cursor-pointer group"
              >
                <span className="w-8 h-8 rounded-lg bg-[#00a223] text-white font-heading font-extrabold text-sm flex items-center justify-center shadow-xs group-hover:bg-[#006115] transition-colors">
                  L
                </span>
                <span className="font-heading font-bold text-base sm:text-lg tracking-tight text-[#1a2029] whitespace-nowrap">
                  Lasdo <span className="text-[#006115]">Futsal</span>
                </span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  goTo('/');
                }}
                className="px-3.5 py-2 text-xs font-bold rounded-lg bg-[#00a223] hover:bg-[#006115] text-white transition-colors whitespace-nowrap cursor-pointer"
              >
                Tampilan Customer
              </button>
            </div>
          </div>
        </header>
      )}
    </>
  );
}
