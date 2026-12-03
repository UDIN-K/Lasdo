import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';

export default function Footer({ onSwitchToAdmin }) {
  return (
    <footer className="bg-white text-slate-600 pt-10 pb-10 border-t border-slate-200 text-sm">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-8 border-b border-slate-200">
          <div className="md:col-span-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-[#00a223] text-white font-heading font-extrabold text-sm flex items-center justify-center">
                L
              </span>
              <span className="font-heading font-extrabold text-lg tracking-tight text-[#1a2029]">
                lasdo<span className="text-[#006115]">futsal</span>
              </span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed max-w-sm">
              Sistem pemesanan lapangan futsal indoor &amp; gedung serbaguna dengan pengecekan slot kosong real-time, pencegahan bentrok otomatis, dan pembayaran QRIS.
            </p>
            <p className="text-xs font-semibold text-[#006115]">
              Jam Operasional: 06:00 – 24:00 WIB setiap hari
            </p>
          </div>

          <div className="md:col-span-2 space-y-2.5">
            <h4 className="text-xs font-extrabold text-[#1a2029]">Layanan</h4>
            <ul className="text-xs space-y-2">
              <li>
                <Link to="/" className="hover:text-[#006115] transition-colors cursor-pointer">
                  Slot Kosong
                </Link>
              </li>
              <li>
                <Link to="/pesan" className="hover:text-[#006115] transition-colors cursor-pointer">
                  Jadwal &amp; Booking
                </Link>
              </li>
              <li>
                <Link to="/qris" className="hover:text-[#006115] transition-colors cursor-pointer">
                  Cek Status QRIS
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-2.5">
            <h4 className="text-xs font-extrabold text-[#1a2029]">Informasi</h4>
            <ul className="text-xs space-y-2">
              <li>
                <Link to="/fasilitas" className="hover:text-[#006115] transition-colors cursor-pointer">
                  Fasilitas & Tata Tertib
                </Link>
              </li>
              <li>
                <Link to="/bantuan" className="hover:text-[#006115] transition-colors cursor-pointer">
                  Pusat Bantuan
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-2.5">
            <h4 className="text-xs font-extrabold text-[#1a2029]">Pengelola</h4>
            <ul className="text-xs space-y-2">
              <li>
                <button
                  type="button"
                  onClick={onSwitchToAdmin}
                  className="hover:text-[#006115] font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#00a223]" />
                  <span>Masuk Portal Pengelola</span>
                </button>
              </li>
              <li className="text-slate-500">
                PIC: Christino Hirasdo Wiryawan
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-2">
          <p>© 2026 Lasdo Family Futsal · Tim A26-CS150 Capstone Asah 2026.</p>
          <p>Arena Futsal Indoor &amp; Gedung Serbaguna</p>
        </div>
      </div>
    </footer>
  );
}
