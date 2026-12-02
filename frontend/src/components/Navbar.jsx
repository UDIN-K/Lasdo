import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Menu,
  X,
  Search,
  ClipboardCheck,
  QrCode,
  ShieldCheck,
  Home,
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
      {/* Top Announcement Strip (Golrox-inspired) */}
      {!isAdmin && (
        <div className="bg-[#006115] text-white text-[11px] sm:text-xs py-2 px-4">
          <div className="max-w-7xl mx-auto flex items-center justify-center gap-2 text-center">
            <span className="inline-block px-1.5 py-0.5 rounded bg-[#00a223] font-bold text-[10px] uppercase tracking-wide shrink-0">
              Baru
            </span>
            <span className="truncate">
              Buka setiap hari <strong>06:00 – 24:00 WIB</strong> · Booking bebas bentrok &amp; QRIS instan
            </span>
            <Link
              to="/pesan"
              className="font-bold underline underline-offset-2 hover:text-emerald-200 shrink-0 cursor-pointer"
            >
              Pesan Sekarang →
            </Link>
          </div>
        </div>
      )}

      {/* Main Sticky Header (56px crisp white) */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-[0_1px_3px_rgba(26,32,41,0.06)]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-3 h-14">
            {/* Brand Badge & Wordmark */}
            <Link
              to="/"
              onClick={() => {
                setMobileMenuOpen(false);
                goTo('/');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="flex items-center gap-2.5 shrink-0 cursor-pointer group"
            >
              <span className="w-8 h-8 rounded-lg bg-[#00a223] text-white font-heading font-extrabold text-sm flex items-center justify-center shadow-xs group-hover:bg-[#006115] transition-colors">
                L
              </span>
              <span className="font-heading font-bold text-base sm:text-lg tracking-tight text-[#1a2029] whitespace-nowrap">
                Lasdo <span className="text-[#006115]">Futsal</span>
              </span>
            </Link>

            {/* Quick Booking Lookup Bar (Desktop & Tablet) */}
            {!isAdmin && (
              <form
                onSubmit={handleSearchSubmit}
                className="hidden sm:flex items-center flex-1 max-w-xs lg:max-w-sm mx-2"
              >
                <div className="relative w-full">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={quickCode}
                    onChange={(e) => setQuickCode(e.target.value)}
                    placeholder="Cari kode booking (misal LFF-2611-001)..."
                    aria-label="Cari kode booking atau nomor WhatsApp"
                    className="w-full h-9 pl-8 pr-16 rounded-full bg-[#f2f4f7] border border-slate-200 text-xs text-[#1a2029] placeholder:text-slate-400 focus:bg-white focus:border-[#00a223] focus:outline-none transition-colors"
                  />
                  <button
                    type="submit"
                    className="absolute right-1 top-1/2 -translate-y-1/2 h-7 px-3 rounded-full bg-[#00a223] hover:bg-[#006115] text-white text-[11px] font-bold transition-colors cursor-pointer"
                  >
                    Cek
                  </button>
                </div>
              </form>
            )}

            {/* Desktop Nav Links */}
            <nav aria-label="Navigasi Utama" className="hidden lg:flex items-center gap-6 text-xs font-semibold text-slate-600">
              {isAdmin ? (
                <Link
                  to="/"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    goTo('/');
                  }}
                  className="hover:text-[#006115] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Kembali ke Beranda
                </Link>
              ) : (
                <>
                  <Link
                    to="/"
                    className="hover:text-[#006115] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Slot Kosong
                  </Link>
                  <Link
                    to="/pesan"
                    className="hover:text-[#006115] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Jadwal &amp; Pesan
                  </Link>
                  <Link
                    to="/qris"
                    className="hover:text-[#006115] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Status QRIS
                  </Link>
                  <Link
                    to="/fasilitas"
                    className="hover:text-[#006115] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Fasilitas
                  </Link>
                </>
              )}
            </nav>

            {/* Right Action + Mobile Drawer Toggle */}
            <div className="flex items-center gap-2 shrink-0">
              {isAdmin ? (
                <Link
                  to="/"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    goTo('/');
                  }}
                  className="px-3.5 py-2 text-xs font-bold rounded-lg bg-[#00a223] hover:bg-[#006115] text-white transition-colors whitespace-nowrap cursor-pointer"
                >
                  Tampilan Customer
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    goTo('/admin');
                  }}
                  className="px-3.5 py-2 text-xs font-bold rounded-lg bg-[#1a2029] hover:bg-slate-800 text-white transition-colors whitespace-nowrap cursor-pointer"
                >
                  Portal Pengelola
                </button>
              )}

              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
                aria-expanded={mobileMenuOpen}
                className="lg:hidden p-2 rounded-lg text-slate-700 hover:bg-[#f2f4f7] transition-colors cursor-pointer"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* Mobile / Tablet Drawer */}
          {mobileMenuOpen && (
            <div className="lg:hidden py-3 border-t border-slate-200 space-y-3">
              {!isAdmin && (
                <form onSubmit={handleSearchSubmit} className="sm:hidden flex items-center gap-2">
                  <input
                    type="text"
                    value={quickCode}
                    onChange={(e) => setQuickCode(e.target.value)}
                    placeholder="Cari kode booking / nomor HP..."
                    className="flex-1 h-9 px-3 rounded-lg bg-[#f2f4f7] border border-slate-200 text-xs text-[#1a2029] focus:bg-white focus:outline-none focus:border-[#00a223]"
                  />
                  <button
                    type="submit"
                    className="h-9 px-3.5 rounded-lg bg-[#00a223] text-white text-xs font-bold shrink-0"
                  >
                    Cek
                  </button>
                </form>
              )}
              <nav aria-label="Navigasi Mobile" className="grid grid-cols-2 gap-2">
                {isAdmin ? (
                  <Link
                    to="/"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      goTo('/');
                    }}
                    className="px-3 py-2 text-left text-xs font-semibold text-slate-700 bg-[#f2f4f7] hover:bg-slate-200 rounded-lg block"
                  >
                    Kembali ke Beranda
                  </Link>
                ) : (
                  <>
                    <Link
                      to="/"
                      className="px-3 py-2 text-left text-xs font-semibold text-slate-700 bg-[#f2f4f7] hover:bg-slate-200 rounded-lg block"
                    >
                      Slot Kosong
                    </Link>
                    <Link
                      to="/pesan"
                      className="px-3 py-2 text-left text-xs font-semibold text-slate-700 bg-[#f2f4f7] hover:bg-slate-200 rounded-lg block"
                    >
                      Form Pemesanan
                    </Link>
                    <Link
                      to="/qris"
                      className="px-3 py-2 text-left text-xs font-semibold text-slate-700 bg-[#f2f4f7] hover:bg-slate-200 rounded-lg block"
                    >
                      Cek Status QRIS
                    </Link>
                    <Link
                      to="/fasilitas"
                      className="px-3 py-2 text-left text-xs font-semibold text-slate-700 bg-[#f2f4f7] hover:bg-slate-200 rounded-lg block"
                    >
                      Fasilitas &amp; Aturan
                    </Link>
                  </>
                )}
              </nav>
            </div>
          )}
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar (Golrox mobile app feel) */}
      {!isAdmin && (
        <nav
          aria-label="Navigasi Bawah Ponsel"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 shadow-[0_-2px_10px_rgba(26,32,41,0.06)] grid grid-cols-4 h-[64px]"
        >
          <Link
            to="/"
            className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-[#006115] cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Slot</span>
          </Link>
          <Link
            to="/pesan"
            className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-slate-600 hover:text-[#006115] cursor-pointer"
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>Pesan</span>
          </Link>
          <Link
            to="/qris"
            className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-slate-600 hover:text-[#006115] cursor-pointer"
          >
            <QrCode className="w-4 h-4" />
            <span>QRIS</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              goTo('/admin');
            }}
            className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-slate-600 hover:text-[#1a2029] cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Admin</span>
          </button>
        </nav>
      )}
    </>
  );
}
