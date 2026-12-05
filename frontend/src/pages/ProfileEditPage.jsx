import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Loader2, Save, UserCog } from 'lucide-react';
import { fetchProfile, updateProfile } from '../services/api';

function readCustomer() {
  try {
    return JSON.parse(localStorage.getItem('lasdo_customer') || 'null');
  } catch {
    return null;
  }
}

export default function ProfileEditPage() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const ranRef = React.useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const customer = await fetchProfile();
      setEmail(customer.email || '');
      // Default: nama dari OAuth; kalau kosong pakai huruf pertama email.
      setName(customer.name || (customer.email ? customer.email.charAt(0).toUpperCase() : ''));
      setPhone(customer.phone || '');
      localStorage.setItem(
        'lasdo_customer',
        JSON.stringify({ ...readCustomer(), ...customer })
      );
      window.dispatchEvent(new Event('lasdo:customer-updated'));
    } catch (err) {
      setError(err.message || 'Gagal memuat profil. Sesi mungkin sudah berakhir.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;
    if (!localStorage.getItem('lasdo_customer_token')) {
      navigate('/masuk', { replace: true });
      return;
    }
    load();
  }, [load, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      const customer = await updateProfile({ name: name.trim(), phone: phone.trim() });
      localStorage.setItem(
        'lasdo_customer',
        JSON.stringify({ ...readCustomer(), ...customer })
      );
      window.dispatchEvent(new Event('lasdo:customer-updated'));
      setSaved(true);
    } catch (err) {
      setError(err.message || 'Gagal menyimpan perubahan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f7f9] text-[#1a2029] font-sans">
      <div className="max-w-md mx-auto px-4 py-8 space-y-3.5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            aria-label="Kembali"
            className="p-2 rounded-full bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <p className="font-heading text-sm font-extrabold">Edit Profil</p>
            <p className="text-[11px] text-slate-500 truncate">{email || '-'}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 shadow-sm">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs font-bold text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Memuat profil...</span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1.5">
                  Nama tampilan
                </label>
                <div className="relative">
                  <UserCog className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={50}
                    required
                    placeholder="Contoh: Syafri"
                    className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#f6f7f9] border border-slate-200 text-sm font-semibold focus:border-[#00a223] focus:bg-white focus:outline-none transition-colors"
                  />
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5">
                  Muncul di menu akun dan dashboard. Login email default-nya huruf pertama email.
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1.5">
                  Nomor telepon (opsional)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  maxLength={20}
                  placeholder="08xxxxxxxxxx"
                  className="w-full h-11 px-4 rounded-xl bg-[#f6f7f9] border border-slate-200 text-sm font-semibold focus:border-[#00a223] focus:bg-white focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1.5">
                  Alamat email
                </label>
                <input
                  type="email"
                  value={email}
                  disabled
                  className="w-full h-11 px-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-sm font-semibold text-slate-500"
                />
                <p className="text-[11px] text-slate-400 mt-1.5">
                  Email mengikuti metode masuk (Google/Discord/GitHub/OTP) dan tidak bisa diubah di sini.
                </p>
              </div>

              {error && (
                <p className="text-xs font-bold text-[#df2929] bg-rose-50 border border-rose-100 rounded-xl px-3 py-2">
                  {error}
                </p>
              )}
              {saved && (
                <p className="text-xs font-bold text-[#006115] bg-[#e7f7ec] border border-[#c5ebd0] rounded-xl px-3 py-2">
                  Profil tersimpan.
                </p>
              )}

              <button
                type="submit"
                disabled={saving || !name.trim()}
                className="w-full h-11 rounded-full bg-[#00a223] hover:bg-[#006115] disabled:bg-slate-300 disabled:hover:bg-slate-300 text-white text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>{saving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}