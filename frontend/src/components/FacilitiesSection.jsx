import React, { useState } from 'react';
import { Building2 } from 'lucide-react';
import hallImg from '../assets/images/venue_multipurpose_hall_1795716184581.jpg';

export default function FacilitiesSection() {
  const [imgError, setImgError] = useState(false);
  const [mobileTab, setMobileTab] = useState('fasilitas');

  const facilityGroups = [
    {
      title: 'Lapangan Futsal Indoor',
      items: [
        'Rumput sintetis standar indoor lengkap dengan jaring pengaman keliling.',
        'Lampu sorot LED terang dan merata untuk jadwal bermain malam.',
        'Bangku pemain dan area duduk penonton di sisi lapangan.',
      ],
    },
    {
      title: 'Gedung Serbaguna',
      items: [
        'Ruang indoor luas untuk acara keluarga, syukuran warga, senam komunitas, dan gathering.',
        'Tersedia perangkat sound system dan mikrofon acara.',
      ],
    },
    {
      title: 'Kenyamanan & Parkir',
      items: [
        'Ruang ganti, kamar mandi shower air bersih, dan musholla terpisah.',
        'Kantin penyedia minuman dingin dan makanan ringan.',
        'Halaman parkir berpagar untuk mobil dan sepeda motor.',
      ],
    },
  ];

  const rules = [
    'Gunakan sepatu futsal bersol karet/indoor (dilarang sepatu bola berpaku/pull).',
    'Dilarang merokok atau membawa minuman beralkohol di seluruh area lapangan dan gedung.',
    'Datang 10–15 menit sebelum jadwal main agar durasi sewa tidak terpotong.',
    'Buang sampah dan botol minuman pada tempat yang telah disediakan.',
    'Pembatalan atau perubahan jadwal (reschedule) maksimal H-1 melalui pengelola.',
  ];

  const quickHighlights = [
    'Rumput Sintetis Indoor',
    'Lampu LED Malam',
    'Parkir Luas Berpagar',
    'Shower Air Bersih',
    'Musholla',
    'Kantin Arena',
    'Sound System Acara',
    'QRIS Semua Bank/E-Wallet',
  ];

  return (
    <section id="fasilitas" className="py-7 sm:py-10 bg-white scroll-mt-20">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 space-y-7">
        <div>
          <h2 className="font-heading text-xl sm:text-2xl font-extrabold text-[#1a2029] tracking-tight">
            Fasilitas &amp; Tata Tertib Arena
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Sarana yang tersedia untuk pertandingan futsal maupun penyewaan acara warga.
          </p>
        </div>

        {/* Mobile-only clean tabbed layout (zero wall of text) */}
        <div className="md:hidden space-y-4">
          <div className="rounded-2xl overflow-hidden border border-slate-200 bg-[#f2f4f7] h-44 relative">
            {!imgError ? (
              <img
                src={hallImg}
                alt="Gedung serbaguna dan ruang acara indoor Lasdo Family Futsal"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-[#f2f4f7] text-[#1a2029] p-4 text-center">
                <Building2 className="w-8 h-8 text-[#00a223] mb-1.5" />
                <p className="font-heading font-bold text-sm">Gedung Serbaguna Lasdo</p>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent p-3">
              <span className="text-xs font-extrabold text-white block">
                Arena Indoor &amp; Gedung Serbaguna
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-2xl bg-[#f2f4f7] border border-slate-200/80">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Lapangan
              </span>
              <span className="font-heading font-bold text-xs text-[#1a2029] mt-0.5 block">
                Indoor Sintetis
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-[#f2f4f7] border border-slate-200/80">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Jam Buka
              </span>
              <span className="font-heading font-bold text-xs text-[#006115] mt-0.5 block">
                06:00 – 24:00 WIB
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-[#f2f4f7] border border-slate-200/80">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Kamar Mandi
              </span>
              <span className="font-heading font-bold text-xs text-[#1a2029] mt-0.5 block">
                Shower Air Bersih
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-[#f2f4f7] border border-slate-200/80">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Parkir
              </span>
              <span className="font-heading font-bold text-xs text-[#1a2029] mt-0.5 block">
                Luas &amp; Berpagar
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[#f2f4f7] border border-slate-200">
            <button
              type="button"
              onClick={() => setMobileTab('fasilitas')}
              className={`py-2 rounded-full text-xs font-extrabold transition-all cursor-pointer ${
                mobileTab === 'fasilitas'
                  ? 'bg-[#006115] text-white shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              Detail Fasilitas
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('aturan')}
              className={`py-2 rounded-full text-xs font-extrabold transition-all cursor-pointer ${
                mobileTab === 'aturan'
                  ? 'bg-[#006115] text-white shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              Tata Tertib ({rules.length})
            </button>
          </div>

          {mobileTab === 'fasilitas' ? (
            <div className="space-y-2.5">
              {facilityGroups.map((group) => (
                <div
                  key={group.title}
                  className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-xs space-y-2"
                >
                  <h3 className="font-heading font-extrabold text-sm text-[#1a2029]">
                    {group.title}
                  </h3>
                  <ul className="space-y-1.5 text-xs text-slate-600 list-disc list-inside marker:text-[#00a223]">
                    {group.items.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-xs space-y-3">
              <ol className="space-y-2.5 text-xs text-slate-700">
                {rules.map((rule, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="font-heading text-xs font-extrabold text-[#006115] shrink-0 tabular-nums">
                      {String(idx + 1).padStart(2, '0')}.
                    </span>
                    <span className="leading-relaxed">{rule}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>

        {/* Desktop layout: 100% untouched */}
        <div className="hidden md:block space-y-7">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 flex flex-col">
            <div className="flex-1 min-h-[240px] rounded-[20px] overflow-hidden border border-slate-200 bg-[#f2f4f7]">
              {!imgError ? (
                <img
                  src={hallImg}
                  alt="Gedung serbaguna dan ruang acara indoor Lasdo Family Futsal"
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full min-h-[240px] flex flex-col items-center justify-center bg-[#f2f4f7] text-[#1a2029] p-6 text-center">
                  <Building2 className="w-10 h-10 text-[#00a223] mb-2" />
                  <p className="font-heading font-bold">Gedung Serbaguna Lasdo</p>
                </div>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-2.5">
              Area gedung serbaguna Lasdo Family Futsal yang dapat disewa per jam untuk acara keluarga dan pertemuan warga.
            </p>
          </div>

          <div className="lg:col-span-7 bg-[#f2f4f7] rounded-[20px] border border-slate-200/80 divide-y divide-slate-200">
            {facilityGroups.map((group) => (
              <div key={group.title} className="p-5 space-y-2">
                <h3 className="font-heading font-bold text-base text-[#1a2029]">
                  {group.title}
                </h3>
                <ul className="space-y-1.5 text-xs sm:text-sm text-slate-600 list-disc list-inside marker:text-[#00a223]">
                  {group.items.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-[#f2f4f7] p-5 sm:p-6 rounded-[20px] border border-slate-200/80">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 mb-4 border-b border-slate-200">
            <h3 className="font-heading font-extrabold text-base sm:text-lg text-[#1a2029]">
              Tata Tertib Penyewa
            </h3>
            <span className="text-xs text-slate-500">
              Berlaku untuk seluruh penyewa lapangan dan gedung
            </span>
          </div>

          <ol className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3 text-xs sm:text-sm text-slate-700">
            {rules.map((rule, idx) => (
              <li key={idx} className="flex items-start gap-3">
                <span className="font-heading text-xs font-extrabold text-[#006115] shrink-0 mt-0.5 tabular-nums">
                  {String(idx + 1).padStart(2, '0')}.
                </span>
                <span className="leading-relaxed">{rule}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="space-y-2.5">
          <h3 className="font-heading font-bold text-sm text-[#1a2029]">
            Kategori &amp; Fasilitas Populer
          </h3>
          <div className="flex flex-wrap gap-2">
            {quickHighlights.map((tag) => (
              <span
                key={tag}
                className="px-3.5 py-1.5 rounded-full bg-[#f2f4f7] border border-slate-200 text-xs font-semibold text-slate-700"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>
        </div>
      </div>
    </section>
  );
}
