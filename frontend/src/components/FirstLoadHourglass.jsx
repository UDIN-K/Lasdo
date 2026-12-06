import { useEffect, useRef, useState } from 'react';

/**
 * Overlay jam pasir saat pertama kali masuk web / setiap kali halaman
 * dimuat ulang penuh. Tampil sampai data awal (jadwal) selesai diunduh,
 * dengan fallback waktu maksimum supaya tidak pernah menyangkut pengguna.
 */
export default function FirstLoadHourglass({
  isDone = false,
  fallbackMs = 5000,
}) {
  const [visible, setVisible] = useState(true);
  const [fading, setFading] = useState(false);
  // State (bukan ref) supaya perubahan memicu re-render + effect ulang.
  const [minElapsed, setMinElapsed] = useState(false);

  useEffect(() => {
    // Tampil minimal sebentar supaya animasi terlihat, jangan cuma kedip.
    const minTimer = setTimeout(() => setMinElapsed(true), 800);
    // Jaring pengaman: kalau data menggantung (jaringan lambat/gagal),
    // overlay tetap hilang agar pengguna bisa memakai halaman.
    const fallbackTimer = setTimeout(() => setVisible(false), fallbackMs);
    return () => {
      clearTimeout(minTimer);
      clearTimeout(fallbackTimer);
    };
  }, [fallbackMs]);

  useEffect(() => {
    if (!isDone || !minElapsed) return;
    setFading(true);
    const t = setTimeout(() => setVisible(false), 420);
    return () => clearTimeout(t);
  }, [isDone, minElapsed]);

  if (!visible && !fading) return null;

  return (
    <div
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-white transition-opacity duration-500 ${
        fading ? 'opacity-0' : 'opacity-100'
      }`}
      role="status"
      aria-live="polite"
      aria-label="Memuat data"
    >
      <style>{`
        @keyframes hourglass-flip {
          0%, 45% { transform: rotate(0deg); }
          55%, 95% { transform: rotate(180deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes hourglass-falling {
          0% { transform: scaleY(0); }
          55% { transform: scaleY(1); }
          100% { transform: scaleY(0); }
        }
        @keyframes hourglass-grain {
          0% { opacity: 0; transform: translateY(0); }
          20% { opacity: 1; }
          80% { opacity: 1; }
          100% { opacity: 0; transform: translateY(14px); }
        }
        @keyframes load-bar {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
        @keyframes bob {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-5px); }
        }
        .hg { animation: hourglass-flip 1.6s cubic-bezier(.6,.05,.35,.95) infinite; transform-origin: 50% 50%; }
        .hg-sand-top { animation: hourglass-falling 1.6s ease-in-out infinite; transform-origin: 50% top; }
        .hg-sand-bottom { animation: hourglass-falling 1.6s ease-in-out infinite reverse; transform-origin: 50% bottom; }
        .hg-g1 { animation: hourglass-grain .5s linear infinite; }
        .hg-g2 { animation: hourglass-grain .5s linear .12s infinite; }
        .hg-g3 { animation: hourglass-grain .5s linear .26s infinite; }
        .hg-bob { animation: bob 2.4s ease-in-out infinite; }
        .load-bar-run { animation: load-bar 1.1s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .hg, .hg-sand-top, .hg-sand-bottom, .hg-bob { animation: none; }
          .load-bar-run { animation-duration: 3s; }
        }
      `}</style>

      <div className="flex flex-col items-center gap-6 px-6 text-center">
        <div className="hg-bob">
          <svg
            width="86"
            height="86"
            viewBox="0 0 100 100"
            fill="none"
            aria-hidden="true"
          >
            <g className="hg">
              {/* Rangka jam pasir */}
              <rect x="10" y="6" width="80" height="9" rx="3" fill="#1a2029" />
              <rect x="10" y="85" width="80" height="9" rx="3" fill="#1a2029" />
              <path
                d="M20 15 L80 15 L80 44 C80 53 74 57 66 63 L53 73 C51.5 74.3 48.5 74.3 47 73 L34 63 C26 57 20 53 20 44 Z"
                fill="#f1f3f5"
                stroke="#1a2029"
                strokeWidth="5"
                strokeLinejoin="round"
              />
              <path
                d="M20 85 L80 85 L80 56 C80 47 74 43 66 37 L53 27 C51.5 25.7 48.5 25.7 47 27 L34 37 C26 43 20 47 20 56 Z"
                fill="#f1f3f5"
                stroke="#1a2029"
                strokeWidth="5"
                strokeLinejoin="round"
              />
              {/* Pasir atas (menyusut) */}
              <path
                className="hg-sand-top"
                d="M27 22 L73 22 L73 40 C73 47.5 69 50 62.5 55 L53.5 62 C51.5 63.5 48.5 63.5 46.5 62 L37.5 55 C31 50 27 47.5 27 40 Z"
                fill="#f2b63d"
              />
              {/* Butiran jatuh */}
              <rect className="hg-g1" x="48.5" y="63" width="3" height="4" rx="1.5" fill="#f2b63d" />
              <rect className="hg-g2" x="48.5" y="66" width="3" height="4" rx="1.5" fill="#f2b63d" />
              <rect className="hg-g3" x="48.5" y="69" width="3" height="4" rx="1.5" fill="#f2b63d" />
              {/* Pasir bawah (menumpuk) */}
              <path
                className="hg-sand-bottom"
                d="M30 78 L70 78 L70 61 C70 54.5 66 52 60 48 L52.5 42.5 C51 41.5 49 41.5 47.5 42.5 L40 48 C34 52 30 54.5 30 61 Z"
                fill="#f2b63d"
              />
            </g>
          </svg>
        </div>

        <div className="space-y-2">
          <p className="font-heading text-lg font-extrabold tracking-tight text-[#1a2029]">
            Lasdo Futsal
          </p>
          <p className="text-sm font-medium text-[#5c6b7a]">
            Menyiapkan data jadwal…
          </p>
        </div>

        <div className="h-1 w-52 overflow-hidden rounded-full bg-[#e8ecf1]">
          <div className="load-bar-run h-full w-full rounded-full bg-[#1a2029]" />
        </div>
      </div>
    </div>
  );
}