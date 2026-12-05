import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';

export default function OAuthFailurePage() {
  const params = new URLSearchParams(window.location.search);
  const reason =
    params.get('errorDescription') ||
    params.get('error') ||
    'Login dibatalkan atau kredensial tidak valid.';

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#006115] via-[#006a18] to-[#005212] text-white flex flex-col items-center justify-center px-4">
      <div className="w-full max-w-md bg-white text-[#1a2029] rounded-3xl p-7 shadow-2xl text-center">
        <span className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-6 h-6" />
        </span>
        <h2 className="font-heading text-base font-extrabold">Login gagal</h2>
        <p className="text-xs text-slate-500 mt-2">{reason}</p>
        <Link
          to="/masuk"
          className="mt-5 inline-flex items-center justify-center w-full h-11 rounded-xl bg-[#00a223] hover:bg-[#006115] text-white font-extrabold text-sm transition-colors"
        >
          Kembali ke halaman masuk
        </Link>
      </div>
    </div>
  );
}