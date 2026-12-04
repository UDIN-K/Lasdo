import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Mail } from 'lucide-react';

function GoogleIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.4a5.5 5.5 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.6-5.2 3.6-8.8z" />
      <path fill="#34A853" d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.9-3a7.2 7.2 0 0 1-10.7-3.8H1.3v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8l4-3.1z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.7l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1A7.2 7.2 0 0 1 12 4.8z" />
    </svg>
  );
}

function DiscordIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path fill="#5865F2" d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.4.8a14.8 14.8 0 0 1 3.9 1.5A15.6 15.6 0 0 0 12 3.7c-2.5 0-4.8.5-6.9 1.6A14.8 14.8 0 0 1 9 3.8L8.6 3a19.8 19.8 0 0 0-4.9 1.4C1.2 8.1.4 12.4.7 17.4A19.9 19.9 0 0 0 6.9 21l.9-1.5c-1-.3-1.9-.8-2.7-1.4l.6-.5c2.3 1.1 4.9 1.7 7.6 1.7s5.3-.6 7.6-1.7l.6.5c-.8.6-1.7 1-2.7 1.4l.9 1.5a19.9 19.9 0 0 0 6.2-3.6c.4-5.6-.9-9.9-3.6-13zM8.7 14.9c-1.2 0-2.1-1.1-2.1-2.4S7.5 10 8.7 10s2.1 1.1 2.1 2.5-1 2.4-2.1 2.4zm6.6 0c-1.2 0-2.1-1.1-2.1-2.4s.9-2.5 2.1-2.5 2.1 1.1 2.1 2.5-.9 2.4-2.1 2.4z" />
    </svg>
  );
}

export default function LoginPage() {
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [notice, setNotice] = useState('');

  const trimmed = identifier.trim();
  const canContinue = trimmed.length >= 4;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!canContinue) return;
    navigate(`/qris?q=${encodeURIComponent(trimmed)}`);
  };

  const showNotice = () => {
    setNotice('Login Google/Discord belum aktif di MVP — masuk pakai email atau nomor HP dulu ya.');
  };

  return (
    <div className="relative min-h-screen bg-gradient-to-br from-[#006115] via-[#006a18] to-[#005212] text-white flex flex-col">
      {/* Motif samar */}
      <div aria-hidden="true" className="pointer-events-none select-none absolute -top-16 -left-16 w-80 h-80 rounded-full border-[28px] border-white/5" />
      <div aria-hidden="true" className="pointer-events-none select-none absolute bottom-0 right-0 w-96 h-96 rounded-full border-[28px] border-white/5" />

      <div className="relative flex-1 flex flex-col items-center justify-center px-4 py-10 sm:py-14">
        <div className="text-center mb-7 sm:mb-9">
          <h1 className="font-heading text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
            Masuk atau Daftar Akun
            <br />
            lasdofutsal
          </h1>
          <p className="text-xs sm:text-sm text-emerald-100/90 mt-2.5 max-w-md">
            Booking lebih cepat & cek status pesanan langsung. Pakai email atau nomor HP WhatsApp kamu.
          </p>
        </div>

        <div className="w-full max-w-md bg-white text-[#1a2029] rounded-3xl p-6 sm:p-7 shadow-2xl">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h2 className="font-heading text-base font-extrabold text-[#1a2029]">Masuk ke lasdofutsal</h2>
              <p className="text-xs text-slate-500 mt-0.5">Email atau nomor HP WhatsApp kamu!</p>
            </div>
            <span className="w-9 h-9 rounded-full bg-[#00a223] text-white font-heading font-extrabold text-sm flex items-center justify-center shrink-0">
              L
            </span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={identifier}
                onChange={(e) => {
                  setIdentifier(e.target.value);
                  setNotice('');
                }}
                placeholder="08xxxxxxxxxx atau email@contoh.com"
                aria-label="Email atau nomor HP WhatsApp"
                className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 text-sm text-[#1a2029] placeholder:text-slate-400 focus:border-[#00a223] focus:outline-none transition-colors"
              />
            </div>

            <button
              type="submit"
              disabled={!canContinue}
              className={`w-full h-11 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 transition-all ${
                canContinue
                  ? 'bg-[#00a223] hover:bg-[#006115] text-white shadow-sm cursor-pointer'
                  : 'bg-slate-100 text-slate-400 cursor-not-allowed'
              }`}
            >
              <span>Lanjutkan</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="flex items-center gap-3 my-4">
            <span className="flex-1 border-t border-dashed border-slate-200" />
            <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Atau gunakan metode lain</span>
            <span className="flex-1 border-t border-dashed border-slate-200" />
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={showNotice}
              className="w-full h-11 rounded-xl bg-[#f2f4f7] hover:bg-slate-200/70 flex items-center justify-center gap-2.5 text-sm font-bold text-[#1a2029] transition-colors cursor-pointer"
            >
              <GoogleIcon className="w-4.5 h-4.5" />
              <span>Masuk dengan Google</span>
            </button>
            <button
              type="button"
              onClick={showNotice}
              className="w-full h-11 rounded-xl bg-[#f2f4f7] hover:bg-slate-200/70 flex items-center justify-center gap-2.5 text-sm font-bold text-[#1a2029] transition-colors cursor-pointer"
            >
              <DiscordIcon className="w-4.5 h-4.5" />
              <span>Masuk dengan Discord</span>
            </button>
            {notice && (
              <p className="text-[11px] text-amber-700 bg-amber-50 rounded-lg px-3 py-2 text-center">
                {notice}
              </p>
            )}
          </div>

          <p className="text-[11px] text-slate-400 text-center mt-4">
            Dengan masuk kamu setuju <span className="text-[#006115] font-bold">Syarat & Ketentuan</span> Lasdo Family Futsal.
          </p>
        </div>
      </div>

      <p className="relative text-center text-[11px] text-emerald-100/70 pb-6">© 2026 Lasdo Family Futsal</p>
    </div>
  );
}
