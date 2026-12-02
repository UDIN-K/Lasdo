import React from 'react';
import { ChevronRight, Sun, Moon, Building2 } from 'lucide-react';

export default function PackageStripSection({ onSelectPackage }) {
  const packages = [
    {
      id: 'futsal-siang',
      serviceType: 'futsal',
      tag: 'Hemat Siang',
      tagBg: 'bg-[#df2929]',
      frameBg: 'bg-[#cc8100]',
      title: 'Futsal Siang (06–17)',
      subtitle: 'Rp 100.000 / jam · Senin–Jumat',
      suitable: 'Pelajar, Latihan Pagi & Sparing',
      icon: Sun,
      iconColor: 'text-amber-600 bg-amber-50',
    },
    {
      id: 'futsal-malam',
      serviceType: 'futsal',
      tag: 'Jam Favorit',
      tagBg: 'bg-[#00a223]',
      frameBg: 'bg-[#df2929]',
      title: 'Malam & Akhir Pekan',
      subtitle: 'Rp 150.000 / jam · 17–24 & Weekend',
      suitable: 'Komunitas, Karyawan & Turnamen',
      icon: Moon,
      iconColor: 'text-rose-600 bg-rose-50',
    },
    {
      id: 'serbaguna',
      serviceType: 'serbaguna',
      tag: 'Full Hall',
      tagBg: 'bg-[#2563eb]',
      frameBg: 'bg-[#00a223]',
      title: 'Gedung Serbaguna',
      subtitle: 'Rp 300.000 / jam · Sound & Panggung',
      suitable: 'Acara Warga, Syukuran & Gathering',
      icon: Building2,
      iconColor: 'text-[#006115] bg-emerald-50',
    },
  ];

  return (
    <section className="bg-white py-5 sm:py-7">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-2xl sm:rounded-[20px] bg-[#006115] px-4 py-5 sm:px-6 sm:py-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          {/* Left Header Block (Golrox Strip Left Column) */}
          <div className="lg:max-w-xs shrink-0 space-y-2.5 text-white">
            <h2 className="font-heading text-lg sm:text-xl font-extrabold tracking-tight leading-snug">
              Tarif Sewa Resmi Arena!
            </h2>
            <p className="text-xs text-emerald-100/90 leading-relaxed">
              Mulai dari Rp 100rb/jam. Harga langsung dikunci server saat pesanan dibuat.
            </p>
            <div className="inline-flex items-center overflow-hidden rounded-lg text-[10px] font-extrabold uppercase tracking-wide shadow-xs">
              <span className="bg-[#df2929] text-white px-2.5 py-1">100% BEBAS BENTROK</span>
              <span className="bg-white text-[#006115] px-2.5 py-1">TARIF TERKUNCI</span>
            </div>
          </div>

          {/* Right 3 Colored-Frame Package Cards (Golrox Signature) */}
          <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            {packages.map((pkg) => {
              const Icon = pkg.icon;
              return (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => onSelectPackage && onSelectPackage(pkg.serviceType)}
                  className={`group text-left flex flex-col rounded-[20px] p-[3px] ${pkg.frameBg} shadow-md hover:-translate-y-0.5 hover:shadow-lg transition-all cursor-pointer`}
                >
                  <div className="flex items-center justify-between px-2.5 pt-1 pb-1">
                    <span
                      className={`px-2 py-0.5 rounded-md ${pkg.tagBg} text-white text-[10px] font-extrabold uppercase tracking-wide`}
                    >
                      {pkg.tag}
                    </span>
                  </div>

                  <div className="flex-1 w-full rounded-[17px] bg-white px-3.5 py-3 flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-xl ${pkg.iconColor} flex items-center justify-center shrink-0`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="font-heading font-extrabold text-sm text-[#1a2029] truncate">
                          {pkg.title}
                        </div>
                        <div className="text-[11px] font-semibold text-slate-500 truncate tabular-nums">
                          {pkg.subtitle}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#006115] group-hover:translate-x-0.5 transition-all shrink-0" />
                  </div>

                  <div className="px-3 py-1.5 text-[11px] font-medium text-white/95 truncate">
                    Cocok untuk: <strong className="font-bold">{pkg.suitable}</strong>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
