import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  ReceiptText,
  CalendarDays,
  Building2,
  HelpCircle,
  Home,
  Loader2,
  QrCode,
  X,
} from 'lucide-react';
import { lookupBooking } from '../services/api';
import {
  CATEGORY_ITEMS,
  SEARCH_NAV_LINKS,
  readRecentBookingCodes,
  looksLikeBookingQuery,
} from '../data/searchCatalog';

const NAV_ICONS = {
  calendar: CalendarDays,
  receipt: ReceiptText,
  building: Building2,
  help: HelpCircle,
  home: Home,
};

function statusLabel(b, t) {
  if (!b) return '';
  if (b.booking_status === 'Dibatalkan') return t('searchStatusCancelled');
  if (b.payment_status === 'Belum Bayar') return t('searchStatusUnpaid');
  if (b.payment_status === 'Lunas') return t('searchStatusPaid');
  return b.booking_status || '';
}

function bookingSubtitle(b) {
  if (!b) return '';
  const service = b.service_type === 'serbaguna' ? 'Gedung Serbaguna' : 'Lapangan Futsal';
  const jam = `${String(b.start_hour).padStart(2, '0')}:00 – ${String(Number(b.end_hour)).padStart(2, '0')}:00`;
  return `${service} · ${jam} · ${b.date}`;
}

/**
 * Pencarian navbar dengan dropdown live: setiap ketikan langsung mencari
 * (debounce 260 ms) dan hasilnya dikelompokkan per kategori — Pesanan
 * (lokal + lookup API), Kategori Layanan, dan Bantuan/Navigasi.
 */
export default function NavbarSearch({ t, variant = 'desktop' }) {
  const navigate = useNavigate();
  const [value, setValue] = useState('');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [groups, setGroups] = useState({ orders: [], categories: [], links: [] });
  const [activeIndex, setActiveIndex] = useState(-1);
  const [recentCodes, setRecentCodes] = useState(() => readRecentBookingCodes());
  const wrapRef = useRef(null);
  const inputRef = useRef(null);
  const requestIdRef = useRef(0);

  // Kode booking terakhir di perangkat ini: ikuti pembaruan dari halaman pesan.
  useEffect(() => {
    const sync = () => setRecentCodes(readRecentBookingCodes());
    window.addEventListener('lasdo:booking-updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('lasdo:booking-updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const flatRows = [
    ...groups.orders.map((o) => ({ kind: 'order', data: o })),
    ...groups.categories.map((c) => ({ kind: 'category', data: c })),
    ...groups.links.map((l) => ({ kind: 'link', data: l })),
  ];

  const runSearch = useCallback(
    async (raw) => {
      const q = raw.trim();
      const requestId = (requestIdRef.current += 1);

      const allItems = Object.values(CATEGORY_ITEMS).flatMap((cat) =>
        cat.items.map((item) => ({ ...item, heading: cat.heading }))
      );
      const categories = (q
        ? allItems.filter((item) =>
            `${item.label} ${item.sub} ${item.keywords || ''} ${item.heading}`
              .toLowerCase()
              .includes(q.toLowerCase())
          )
        : allItems
      ).slice(0, 6);

      const links = SEARCH_NAV_LINKS.filter((l) =>
        q ? `${l.label} ${l.sub}`.toLowerCase().includes(q.toLowerCase()) : true
      ).slice(0, 4);

      // Pesanan: kalau query terlihat seperti kode booking / no HP, coba
      // lookup langsung ke API; datangnya juga dari riwayat lokal perangkat.
      const localMatched = recentCodes
        .filter((code) => !q || code.toLowerCase().includes(q.toLowerCase()))
        .slice(0, q ? 3 : 5);

      const codesToFetch = [...localMatched];
      if (q && looksLikeBookingQuery(q) && !codesToFetch.some((c) => c.toLowerCase() === q.toLowerCase())) {
        codesToFetch.push(q);
      }

      setLoading(true);
      try {
        const results = await Promise.allSettled(codesToFetch.map((code) => lookupBooking(code)));
        if (requestId !== requestIdRef.current) return; // respons kedaluwarsa
        const seen = new Set();
        const orders = [];
        for (const r of results) {
          if (r.status !== 'fulfilled' || !r.value) continue;
          const top = r.value;
          const matches = Array.isArray(top.matches) && top.matches.length ? top.matches : [top];
          for (const b of matches) {
            if (seen.has(b.booking_code)) continue;
            seen.add(b.booking_code);
            orders.push(b);
          }
        }
        setGroups({ orders: orders.slice(0, 6), categories, links });
      } catch {
        if (requestId !== requestIdRef.current) return;
        setGroups({ orders: [], categories, links });
      } finally {
        if (requestId === requestIdRef.current) setLoading(false);
      }
    },
    [recentCodes]
  );

  // Auto-search tiap ketikan (debounce 260 ms).
  useEffect(() => {
    if (!open) return undefined;
    const id = setTimeout(() => runSearch(value), 260);
    return () => clearTimeout(id);
  }, [value, open, runSearch]);

  // Tutup dropdown saat klik di luar / Escape.
  useEffect(() => {
    if (!open) return undefined;
    const onClickOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onEsc = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const goOrder = (code) => {
    setOpen(false);
    navigate(`/qris?q=${encodeURIComponent(code)}`);
  };

  const activateRow = (row) => {
    if (!row) return;
    if (row.kind === 'order') goOrder(row.data.booking_code);
    else if (row.kind === 'category' || row.kind === 'link') {
      setOpen(false);
      navigate(row.data.to);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const q = value.trim();
    if (activeIndex >= 0 && flatRows[activeIndex]) {
      activateRow(flatRows[activeIndex]);
      return;
    }
    setOpen(false);
    navigate(q ? `/qris?q=${encodeURIComponent(q)}` : '/qris');
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) setOpen(true);
      setActiveIndex((prev) => (prev + 1 < flatRows.length ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? flatRows.length - 1 : prev - 1));
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  useEffect(() => {
    setActiveIndex(-1);
  }, [groups]);

  const q = value.trim();
  const hasResults = flatRows.length > 0;
  const qrLabel = q || t('searchOrderGeneric');

  const renderGroupHeader = (label, count) => (
    <div className="flex items-center justify-between px-3 pt-2.5 pb-1">
      <span className="text-[10px] font-extrabold uppercase tracking-wide text-slate-400">{label}</span>
      {count > 0 && <span className="text-[10px] font-bold text-slate-400 tabular-nums">{count}</span>}
    </div>
  );

  const renderOrderRow = (b, idx) => {
    const flatIdx = idx;
    const active = flatIdx === activeIndex;
    return (
      <div
        key={b.booking_code}
        className={`flex items-center gap-2.5 px-3 py-2 transition-colors ${
          active ? 'bg-[#e7f7ec]' : 'hover:bg-[#f2f4f7]'
        }`}
      >
        <span className="w-8 h-8 rounded-full bg-[#006115] text-white flex items-center justify-center shrink-0">
          <ReceiptText className="w-4 h-4" />
        </span>
        <button
          type="button"
          onClick={() => goOrder(b.booking_code)}
          className="min-w-0 flex-1 text-left cursor-pointer"
        >
          <span className="block text-xs font-extrabold text-[#1a2029] truncate">{b.booking_code}</span>
          <span className="block text-[11px] text-slate-500 truncate">
            {bookingSubtitle(b)}
            {statusLabel(b, t) ? ` · ${statusLabel(b, t)}` : ''}
          </span>
        </button>
        <button
          type="button"
          onClick={() => goOrder(b.booking_code)}
          className="shrink-0 inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-[#00a223] hover:bg-[#006115] text-white text-[10px] font-extrabold transition-colors cursor-pointer"
        >
          <QrCode className="w-3 h-3" />
          <span>{t('searchBtnCek')}</span>
        </button>
      </div>
    );
  };

  const renderCategoryRow = (item, flatIdx) => {
    const active = flatIdx === activeIndex;
    return (
      <button
        key={item.label}
        type="button"
        onClick={() => {
          setOpen(false);
          navigate(item.to);
        }}
        className={`w-full flex items-center gap-2.5 px-3 py-2 transition-colors text-left cursor-pointer ${
          active ? 'bg-[#e7f7ec]' : 'hover:bg-[#f2f4f7]'
        }`}
      >
        <span className="w-7 h-7 rounded-full bg-[#f2f4f7] text-[#006115] font-extrabold text-[10px] flex items-center justify-center shrink-0">
          {item.badge}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-bold text-[#1a2029] truncate">{item.label}</span>
          <span className="block text-[11px] text-slate-500 truncate">{item.sub}</span>
        </span>
      </button>
    );
  };

  const renderLinkRow = (item, flatIdx) => {
    const active = flatIdx === activeIndex;
    const Icon = NAV_ICONS[item.icon] || HelpCircle;
    return (
      <button
        key={item.to}
        type="button"
        onClick={() => {
          setOpen(false);
          navigate(item.to);
        }}
        className={`w-full flex items-center gap-2.5 px-3 py-2 transition-colors text-left cursor-pointer ${
          active ? 'bg-[#e7f7ec]' : 'hover:bg-[#f2f4f7]'
        }`}
      >
        <span className="w-7 h-7 rounded-full bg-[#f2f4f7] text-slate-600 flex items-center justify-center shrink-0">
          <Icon className="w-3.5 h-3.5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-bold text-[#1a2029] truncate">{item.label}</span>
          <span className="block text-[11px] text-slate-500 truncate">{item.sub}</span>
        </span>
      </button>
    );
  };

  return (
    <div ref={wrapRef} className="relative w-full">
      <form onSubmit={handleSubmit} className="w-full">
        <div className="relative w-full">
          <Search
            className={`${variant === 'mobile' ? 'w-3.5 h-3.5 left-3.5' : 'w-4 h-4 left-4'} text-slate-400 absolute top-1/2 -translate-y-1/2 pointer-events-none`}
          />
          <input
            ref={inputRef}
            type="text"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            placeholder={t(variant === 'mobile' ? 'searchPlaceholderMobile' : 'searchPlaceholder')}
            aria-label={t(variant === 'mobile' ? 'searchPlaceholderMobile' : 'searchPlaceholder')}
            aria-expanded={open}
            role="combobox"
            aria-controls="navbar-search-results"
            className={
              variant === 'mobile'
                ? 'w-full h-9 pl-9 pr-14 rounded-full bg-[#f2f4f7] border border-slate-200 text-xs text-[#1a2029] placeholder:text-slate-400 focus:bg-white focus:border-[#00a223] focus:outline-none'
                : 'w-full h-10 pl-10 pr-10 rounded-full bg-white border border-slate-200 text-xs sm:text-sm text-[#1a2029] placeholder:text-slate-400 focus:border-[#00a223] focus:outline-none transition-colors shadow-[0_1px_2px_rgba(26,32,41,0.04)]'
            }
          />
          {loading && variant !== 'mobile' && (
            <Loader2 className="w-4 h-4 right-4 text-slate-400 absolute top-1/2 -translate-y-1/2 animate-spin pointer-events-none" />
          )}
          {!loading && value && variant !== 'mobile' && (
            <button
              type="button"
              onClick={() => {
                setValue('');
                inputRef.current?.focus();
              }}
              aria-label={t('searchClear')}
              className="right-4 text-slate-400 hover:text-slate-700 absolute top-1/2 -translate-y-1/2 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          {variant === 'mobile' && (
            <button
              type="submit"
              className="absolute right-1 top-1/2 -translate-y-1/2 h-7 px-3 rounded-full bg-[#00a223] text-white text-[11px] font-bold cursor-pointer"
            >
              Cek
            </button>
          )}
        </div>
      </form>

      {open && (
        <div
          id="navbar-search-results"
          role="listbox"
          style={{ width: '100%' }}
          className="absolute top-full mt-2 z-50 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
        >
          <div className="max-h-[min(70vh,420px)] overflow-y-auto divide-y divide-slate-100">
            {/* Grup Pesanan */}
            {groups.orders.length > 0 && (
              <div>
                {renderGroupHeader(t('searchGroupPesanan'), groups.orders.length)}
                {groups.orders.map((b, i) => renderOrderRow(b, i))}
              </div>
            )}

            {/* Grup Kategori Layanan */}
            {groups.categories.length > 0 && (
              <div>
                {renderGroupHeader(t('searchGroupKategori'), groups.categories.length)}
                {groups.categories.map((item, i) => renderCategoryRow(item, groups.orders.length + i))}
              </div>
            )}

            {/* Grup Bantuan / Navigasi */}
            {groups.links.length > 0 && (
              <div>
                {renderGroupHeader(t('searchGroupBantuan'), groups.links.length)}
                {groups.links.map((item, i) =>
                  renderLinkRow(item, groups.orders.length + groups.categories.length + i)
                )}
              </div>
            )}

            {/* Tidak ada hasil + tombol cek pesanan manual */}
            {!loading && !hasResults && (
              <div className="px-3 py-4 text-center">
                <p className="text-[11px] font-semibold text-slate-500">
                  {t('searchNoResult')} <span className="font-extrabold text-[#1a2029]">“{qrLabel}”</span>
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    navigate(`/qris?q=${encodeURIComponent(qrLabel)}`);
                  }}
                  className="mt-2 inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-[#00a223] hover:bg-[#006115] text-white text-[11px] font-extrabold transition-colors cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>{t('searchBtnCek')}</span>
                </button>
              </div>
            )}

            {loading && !hasResults && (
              <div className="px-3 py-6 text-center text-[11px] font-semibold text-slate-400">
                {t('searchLoading')}
              </div>
            )}
          </div>

          {/* Footer: selalu ada jalan ke halaman Pesanan */}
          <div className="px-3 py-2 border-t border-slate-100 bg-[#f6fbf7]">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate(q ? `/qris?q=${encodeURIComponent(q)}` : '/qris');
              }}
              className="w-full flex items-center justify-between text-[11px] font-extrabold text-[#006115] hover:underline cursor-pointer"
            >
              <span>{q ? `${t('searchBtnCek')} “${q}”` : t('searchOpenOrders')}</span>
              <ReceiptText className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}