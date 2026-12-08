import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Mail, KeyRound, ArrowLeft, RefreshCw } from 'lucide-react';
import { requestOtp, verifyOtp } from '../services/api';
import { account } from '../services/appwrite';
import { GithubIcon } from '../components/GithubIcon';

const SUCCESS_ORIGIN =
  typeof window !== 'undefined' ? window.location.origin : '';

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

const RESEND_COOLDOWN = 60;

export default function LoginPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState('email');
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [devCode, setDevCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const codeInputRef = useRef(null);

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier.trim());
  const canContinue = emailValid && !loading;
  const canVerify = /^\d{6}$/.test(code.trim()) && !loading;

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  // Guard halaman auth: kalau sudah ada sesi OAuth Appwrite, lempar ke dashboard.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await account.get();
        if (alive) window.location.replace('/dashboard');
      } catch {
        // belum login OAuth — biarkan halaman masuk tampil
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (step === 'otp' && codeInputRef.current) {
      codeInputRef.current.focus();
    }
  }, [step]);

  const sendOtp = async (targetEmail, { silent = false } = {}) => {
    setLoading(true);
    setError('');
    if (!silent) setInfo('');
    try {
      const data = await requestOtp(targetEmail);
      setEmail(targetEmail);
      setStep('otp');
      setCooldown(RESEND_COOLDOWN);
      setDevCode(data.devCode || '');
      setInfo(data.message || 'Kode verifikasi sudah dikirim.');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = (e) => {
    e.preventDefault();
    if (!canContinue) return;
    sendOtp(identifier.trim());
  };

  const handleVerifySubmit = async (e) => {
    e.preventDefault();
    if (!canVerify) return;
    setLoading(true);
    setError('');
    try {
      const data = await verifyOtp(email, code.trim());
      localStorage.setItem('lasdo_customer_token', data.token);
      localStorage.setItem('lasdo_customer', JSON.stringify(data.customer));
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const notice = error ? (
    <p className="text-[11px] text-rose-700 bg-rose-50 rounded-lg px-3 py-2 text-center">{error}</p>
  ) : info ? (
    <p className="text-[11px] text-emerald-700 bg-emerald-50 rounded-lg px-3 py-2 text-center">{info}</p>
  ) : null;

  // Google/Discord: redirect ke halaman consent provider, lalu Appwrite
  // mengembalikan userId & secret ke /auth/success.
  const startOAuth = (provider) => {
    setError('');
    setInfo('');
    setLoading(true);
    try {
      account.createOAuth2Token(
        provider,
        `${SUCCESS_ORIGIN}/auth/success`,
        `${SUCCESS_ORIGIN}/auth/failure`
      );
      // createOAuth2Token langsung redirect browser; halaman ini akan dibongkar.
    } catch (err) {
      setError(err.message || 'Gagal memulai login. Coba lagi.');
      setLoading(false);
    }
  };

  const handleBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  return (
    <div className="relative min-h-screen bg-gradient-to-br from-[#006115] via-[#006a18] to-[#005212] text-white flex flex-col">
      {/* Motif samar */}
      <div aria-hidden="true" className="pointer-events-none select-none absolute -top-16 -left-16 w-80 h-80 rounded-full border-[28px] border-white/5" />
      <div aria-hidden="true" className="pointer-events-none select-none absolute bottom-0 right-0 w-96 h-96 rounded-full border-[28px] border-white/5" />

      <div className="relative z-10 w-full max-w-5xl mx-auto px-4 pt-4 sm:pt-6">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Kembali ke halaman sebelumnya"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs sm:text-sm font-bold backdrop-blur-xs transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali</span>
        </button>
      </div>

      <div className="relative flex-1 flex flex-col items-center justify-center px-4 py-6 sm:py-10">
        <div className="text-center mb-7 sm:mb-9">
          <h1 className="font-heading text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
            Masuk atau Daftar Akun
            <br />
            lasdofutsal
          </h1>
          <p className="text-xs sm:text-sm text-emerald-100/90 mt-2.5 max-w-md">
            Booking lebih cepat & cek status pesanan langsung. Verifikasi aman pakai kode OTP email.
          </p>
        </div>

        <div className="w-full max-w-md bg-white text-[#1a2029] rounded-3xl p-6 sm:p-7 shadow-2xl">
          {step === 'email' ? (
            <>
              <div className="flex items-start justify-between gap-3 mb-4">
                <div>
                  <h2 className="font-heading text-base font-extrabold text-[#1a2029]">Masuk ke lasdofutsal</h2>
                  <p className="text-xs text-slate-500 mt-0.5">Alamat email aktif kamu!</p>
                </div>
                <span className="w-9 h-9 rounded-full bg-[#00a223] text-white font-heading font-extrabold text-sm flex items-center justify-center shrink-0">
                  L
                </span>
              </div>

              <form onSubmit={handleEmailSubmit} className="space-y-3">
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      setError('');
                    }}
                    placeholder="email@contoh.com"
                    aria-label="Alamat email"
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
                  {loading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Mengirim kode...</span>
                    </>
                  ) : (
                    <>
                      <span>Lanjutkan</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
                {notice}
              </form>

              <div className="flex items-center gap-3 my-4">
                <span className="flex-1 border-t border-dashed border-slate-200" />
                <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Atau gunakan metode lain</span>
                <span className="flex-1 border-t border-dashed border-slate-200" />
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => startOAuth('google')}
                  disabled={loading}
                  className="w-full h-11 rounded-xl bg-[#f2f4f7] hover:bg-slate-200/70 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2.5 text-sm font-bold text-[#1a2029] transition-colors cursor-pointer"
                >
                  <GoogleIcon className="w-4.5 h-4.5" />
                  <span>Masuk dengan Google</span>
                </button>
                <button
                  type="button"
                  onClick={() => startOAuth('discord')}
                  disabled={loading}
                  className="w-full h-11 rounded-xl bg-[#f2f4f7] hover:bg-slate-200/70 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2.5 text-sm font-bold text-[#1a2029] transition-colors cursor-pointer"
                >
                  <DiscordIcon className="w-4.5 h-4.5" />
                  <span>Masuk dengan Discord</span>
                </button>
                <button
                  type="button"
                  onClick={() => startOAuth('github')}
                  disabled={loading}
                  className="w-full h-11 rounded-xl bg-[#f2f4f7] hover:bg-slate-200/70 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2.5 text-sm font-bold text-[#1a2029] transition-colors cursor-pointer"
                >
                  <GithubIcon className="w-4.5 h-4.5" />
                  <span>Masuk dengan GitHub</span>
                </button>
              </div>

              <p className="text-[11px] text-slate-400 text-center mt-4">
                Dengan masuk kamu setuju <span className="text-[#006115] font-bold">Syarat & Ketentuan</span> Lasdo Family Futsal.
              </p>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setStep('email');
                  setCode('');
                  setError('');
                  setInfo('');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-[#006115] mb-4 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Ganti email</span>
              </button>

              <div className="flex items-start justify-between gap-3 mb-4">
                <div>
                  <h2 className="font-heading text-base font-extrabold text-[#1a2029]">Masukkan Kode Verifikasi</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Kode 6 angka dikirim ke <span className="font-bold text-[#1a2029]">{email}</span>
                  </p>
                </div>
                <span className="w-9 h-9 rounded-full bg-[#e7f7ec] text-[#006115] flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4" />
                </span>
              </div>

              <form onSubmit={handleVerifySubmit} className="space-y-3">
                <input
                  ref={codeInputRef}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                    setError('');
                  }}
                  placeholder="000000"
                  aria-label="Kode verifikasi 6 angka"
                  className="w-full h-14 rounded-xl border border-slate-200 text-center text-2xl font-extrabold tracking-[0.6em] text-[#1a2029] placeholder:text-slate-300 focus:border-[#00a223] focus:outline-none transition-colors tabular-nums"
                />

                <button
                  type="submit"
                  disabled={!canVerify}
                  className={`w-full h-11 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 transition-all ${
                    canVerify
                      ? 'bg-[#00a223] hover:bg-[#006115] text-white shadow-sm cursor-pointer'
                      : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  {loading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Memverifikasi...</span>
                    </>
                  ) : (
                    <span>Verifikasi & Masuk</span>
                  )}
                </button>
                {notice}
              </form>

              <div className="flex items-center justify-between mt-4 text-[11px]">
                <button
                  type="button"
                  disabled={cooldown > 0 || loading}
                  onClick={() => sendOtp(email, { silent: true })}
                  className={`font-bold inline-flex items-center gap-1.5 ${
                    cooldown > 0 || loading ? 'text-slate-400 cursor-not-allowed' : 'text-[#006115] hover:underline cursor-pointer'
                  }`}
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>{cooldown > 0 ? `Kirim ulang (${cooldown}s)` : 'Kirim ulang kode'}</span>
                </button>
                <span className="text-slate-400">Kode berlaku 10 menit</span>
              </div>

              {devCode && (
                <p className="text-[10px] text-slate-400 text-center mt-3">
                  Mode pengembangan (email belum dikonfigurasi) — kode: <span className="font-bold text-slate-600 tabular-nums">{devCode}</span>
                </p>
              )}

              <p className="text-[11px] text-slate-400 text-center mt-4">
                Belum dapat kode? Cek folder spam atau <span className="text-[#006115] font-bold">hubungi pengelola</span>.
              </p>
            </>
          )}
        </div>
      </div>

      <p className="relative text-center text-[11px] text-emerald-100/70 pb-6">© 2026 Lasdo Family Futsal</p>
    </div>
  );
}
