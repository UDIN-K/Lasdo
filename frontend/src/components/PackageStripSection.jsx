import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Sun, Moon, Building2, Clock } from 'lucide-react';

export default function PackageStripSection() {
  const packages = [
    {
      id: 'futsal-siang',
      serviceType: 'futsal',
      tag: 'Hemat Siang',
      tagBg: 'bg-[#df2929]',
      frameBg: 'bg-[#cc8100]',
      title: 'Futsal Siang (06–17)',
      subtitle: 'Rp 100.000 / jam · Senin–Jumat',
      suitable: 'Pelajar & Latihan',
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
      suitable: 'Komunitas & Turnamen',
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
      suitable: 'Acara Warga & Syukuran',
      icon: Building2,
      iconColor: 'text-[#006115] bg-emerald-50',
    },
  ];

  return (
    <section className="bg-white py-4 sm:py-6">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-2xl sm:rounded-[20px] bg-[#006115] px-4 py-5 sm:px-6 sm:py-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            {/* Motif dekoratif samar di atas kanvas hijau */}
            <div aria-hidden="true" className="pointer-events-none select-none absolute -top-10 -left-8 w-40 h-40 rounded-full border-[24px] border-white/5" />
            <div aria-hidden="true" className="pointer-events-none select-none absolute -bottom-16 right-[14%] w-48 h-48 rounded-full border-[24px] border-white/5" />
            <Sun aria-hidden="true" className="pointer-events-none select-none absolute top-3 right-2 w-20 h-20 text-white/10 rotate-12" />
            <Moon aria-hidden="true" className="pointer-events-none select-none absolute bottom-2 right-[7%] w-16 h-16 text-white/10 -rotate-6" />
            <Clock aria-hidden="true" className="pointer-events-none select-none absolute top-2 left-[34%] w-14 h-14 text-white/10 rotate-3" />
            <Building2 aria-hidden="true" className="pointer-events-none select-none absolute -bottom-5 right-[24%] w-16 h-16 text-white/10 rotate-6" />
          <div className="lg:max-w-xs shrink-0 space-y-2 text-white">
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

          <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-3">
            {packages.map((pkg) => {
              const Icon = pkg.icon;
              return (
                <Link
                  key={pkg.id}
                  to={`/pesan?service=${pkg.serviceType}`}
                  className={`group relative text-left flex flex-col rounded-[16px] p-[3px] ${pkg.frameBg} shadow-md hover:-translate-y-0.5 hover:shadow-lg transition-all cursor-pointer`}
                >
                  <span
                    className={`absolute top-0 right-2 z-10 -translate-y-1/2 px-2 py-0.5 rounded-md ${pkg.tagBg} text-white text-[10px] font-extrabold uppercase tracking-wide shadow-sm whitespace-nowrap`}
                  >
                    {pkg.tag}
                  </span>

                  <div className="flex-1 w-full rounded-[13px] bg-white px-3.5 py-3.5 flex items-center gap-3">
                    <span
                      className={`w-10 h-10 rounded-xl ${pkg.iconColor} flex items-center justify-center shrink-0`}
                    >
                      <Icon className="w-5 h-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="font-heading font-extrabold text-sm text-[#1a2029] truncate">
                        {pkg.title}
                      </div>
                      <div className="text-xs font-semibold text-slate-500 truncate tabular-nums">
                        {pkg.subtitle}
                      </div>
                    </div>
                    <span className="w-6 h-6 rounded-full bg-slate-100 group-hover:bg-[#e7f7ec] flex items-center justify-center shrink-0 transition-colors">
                      <ChevronRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-[#006115]" />
                    </span>
                  </div>

                  <div className="px-3 py-1.5 text-[10px] font-bold text-white/95 truncate">
                    Cocok untuk: {pkg.suitable}
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}