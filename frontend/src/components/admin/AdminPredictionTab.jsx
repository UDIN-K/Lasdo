import React, { useState, useMemo, useEffect } from 'react';
import {
  TrendingUp,
  AlertTriangle,
  MessageSquareText,
  BarChart3,
  Activity,
  Calendar,
  Target,
  Clock,
} from 'lucide-react';

const NAMA_BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const NAMA_HARI_PENDEK = {
  Senin: 'Sen',
  Selasa: 'Sel',
  Rabu: 'Rab',
  Kamis: 'Kam',
  Jumat: 'Jum',
  Sabtu: 'Sab',
  Minggu: 'Min',
};

function formatTanggalPendek(iso) {
  if (!iso || typeof iso !== 'string') return '-';
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
  const [, month, day] = parts;
  return `${String(day).padStart(2, '0')} ${NAMA_BULAN[month - 1] || ''}`;
}

function formatTanggalLengkap(iso) {
  if (!iso || typeof iso !== 'string') return '-';
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
  const [year, month, day] = parts;
  return `${String(day).padStart(2, '0')} ${NAMA_BULAN[month - 1] || ''} ${year}`;
}

function getLevelBadgeStyle(scorePercent) {
  if (scorePercent >= 75) return 'bg-red-50 text-red-700 border-red-200';
  if (scorePercent >= 50) return 'bg-amber-50 text-amber-700 border-amber-200';
  if (scorePercent >= 30) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  return 'bg-slate-100 text-slate-600 border-slate-200';
}

function buildSmoothSvgPath(points, minY = 0, maxY = 1000) {
  if (!points || points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  const clampY = (val) => Math.max(minY, Math.min(maxY, val));
  let path = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? i : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2 < points.length ? i + 2 : i + 1];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = clampY(p1.y + (p2.y - p0.y) / 6);
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = clampY(p2.y - (p3.y - p1.y) / 6);

    path += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return path;
}

export default function AdminPredictionTab({
  predictionDate,
  setPredictionDate,
  predictionData,
  isLoadingPrediction,
  onLoadPrediction,
  testHour,
  setTestHour,
  hourValidationResult,
  isTestingHour,
  onTestHourValidation,
  intentInput,
  setIntentInput,
  intentResult,
  isClassifying,
  onTestIntent,
}) {
  // Pill pilihan diagram: 'daily' (Prediksi 7 Hari ke Depan) | 'hourly' (Tren Keramaian Sepanjang Hari)
  const [activeChart, setActiveChart] = useState('daily');
  const [hoveredDayIndex, setHoveredDayIndex] = useState(null);
  const [selectedHourIndex, setSelectedHourIndex] = useState(null);

  // Kunci jendela prediksi mentok 7 hari dari muatan awal agar tidak terus bergeser ke depan
  const [fixedDailyForecast, setFixedDailyForecast] = useState([]);
  const [fixedSource, setFixedSource] = useState(null);
  const [dateLimitNotice, setDateLimitNotice] = useState('');

  useEffect(() => {
    const incoming = Array.isArray(predictionData?.dailyForecast)
      ? predictionData.dailyForecast.slice(0, 7)
      : [];
    if (incoming.length === 0) return;

    if (
      fixedDailyForecast.length === 0 ||
      (fixedSource !== 'external_ml_api' && predictionData?.source === 'external_ml_api')
    ) {
      setFixedDailyForecast(incoming);
      setFixedSource(predictionData?.source || 'local');
    }
  }, [predictionData, fixedDailyForecast.length, fixedSource]);

  const dailyList = useMemo(() => {
    if (fixedDailyForecast.length > 0) return fixedDailyForecast;
    return Array.isArray(predictionData?.dailyForecast)
      ? predictionData.dailyForecast.slice(0, 7)
      : [];
  }, [fixedDailyForecast, predictionData]);

  const windowStart = dailyList[0]?.tanggal || '';
  const windowEnd = dailyList[dailyList.length - 1]?.tanggal || '';

  const hourlyList = useMemo(() => {
    return Array.isArray(predictionData?.predictions) ? predictionData.predictions : [];
  }, [predictionData]);

  const selectedDayItem = useMemo(() => {
    const matched = dailyList.find((d) => d.tanggal === predictionDate);
    return matched || predictionData?.todayForecast || dailyList[0] || null;
  }, [dailyList, predictionDate, predictionData]);

  const isFirstDaySelected = !windowStart || !selectedDayItem?.tanggal || selectedDayItem.tanggal === windowStart;

  const accuracy = predictionData?.accuracyMetrics || null;
  const maeDisplay =
    accuracy?.rata_rata_meleset_jam ??
    (typeof accuracy?.mae === 'number' ? Number(accuracy.mae.toFixed(1)) : 1.1);

  const peakHourItem = useMemo(() => {
    if (hourlyList.length === 0) return null;
    return hourlyList.reduce((best, curr) =>
      (curr.scorePercent ?? 0) > (best.scorePercent ?? 0) ? curr : best
    );
  }, [hourlyList]);

  // Skala maksimal sumbu Y untuk diagram batang 7 hari (minimal 10 jam, maksimal 18 jam)
  const maxDailyHours = useMemo(() => {
    if (dailyList.length === 0) return 18;
    const peak = Math.max(...dailyList.map((d) => Number(d.prediksi_jam_tersewa) || 0));
    return Math.min(18, Math.max(10, Math.ceil((peak + 2) / 2) * 2));
  }, [dailyList]);

  // Koordinat SVG untuk grafik tren sepanjang hari (tanpa library eksternal)
  const hourlyChartGeometry = useMemo(() => {
    const width = 760;
    const height = 270;
    const padLeft = 46;
    const padRight = 22;
    const padTop = 22;
    const padBottom = 38;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const points = hourlyList.map((item, idx) => {
      const ratioX = hourlyList.length > 1 ? idx / (hourlyList.length - 1) : 0;
      const pct = Math.max(0, Math.min(100, Number(item.scorePercent) || 0));
      const x = padLeft + ratioX * plotW;
      const y = padTop + plotH - (pct / 100) * plotH;
      return { ...item, idx, x, y, pct };
    });

    const baselineY = padTop + plotH;
    const linePath = buildSmoothSvgPath(points, padTop, baselineY);
    const areaPath =
      points.length > 0
        ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${baselineY.toFixed(1)} L ${points[0].x.toFixed(1)} ${baselineY.toFixed(1)} Z`
        : '';

    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      padBottom,
      plotW,
      plotH,
      baselineY,
      points,
      linePath,
      areaPath,
    };
  }, [hourlyList]);

  const activeHourlyPoint = useMemo(() => {
    if (hourlyChartGeometry.points.length === 0) return null;
    if (
      selectedHourIndex !== null &&
      selectedHourIndex >= 0 &&
      selectedHourIndex < hourlyChartGeometry.points.length
    ) {
      return hourlyChartGeometry.points[selectedHourIndex];
    }
    if (peakHourItem) {
      const found = hourlyChartGeometry.points.find((p) => p.hour === peakHourItem.hour);
      if (found) return found;
    }
    return hourlyChartGeometry.points[0];
  }, [hourlyChartGeometry.points, selectedHourIndex, peakHourItem]);

  const handleDateChange = (rawDate) => {
    if (!rawDate) return;
    let nextDate = rawDate;

    if (windowStart && nextDate < windowStart) {
      nextDate = windowStart;
      setDateLimitNotice(
        `Tanggal dibatasi mulai ${formatTanggalLengkap(windowStart)} (rentang 7 hari ke depan).`
      );
    } else if (windowEnd && nextDate > windowEnd) {
      nextDate = windowEnd;
      setDateLimitNotice(
        `Prediksi mentok 7 hari ke depan (maksimal ${formatTanggalLengkap(windowEnd)}).`
      );
    } else {
      setDateLimitNotice('');
    }

    setPredictionDate(nextDate);
    setSelectedHourIndex(null);
    onLoadPrediction(nextDate);
  };

  const handleSelectDayFromBar = (tanggal) => {
    if (!tanggal) return;
    setDateLimitNotice('');
    setPredictionDate(tanggal);
    setSelectedHourIndex(null);
    onLoadPrediction(tanggal);
    setActiveChart('hourly');
  };

  const statusHariLabel = predictionData?.holiday?.isHoliday
    ? `Libur (${predictionData.holiday.name})`
    : predictionData?.isWeekend
    ? 'Akhir Pekan'
    : 'Hari Kerja';

  const isExternalModel = predictionData?.source === 'external_ml_api';

  const modelHarianUtama = accuracy?.model_harian?.utama;
  const modelHarianPembanding = accuracy?.model_harian?.pembanding;
  const modelJamUtama = accuracy?.model_per_jam?.utama;
  const modelJamPembanding = accuracy?.model_per_jam?.pembanding;

  return (
    <div className="space-y-6">
      {/* Header Kontrol Tanggal */}
      <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/90 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="font-heading font-bold text-base sm:text-lg text-slate-900 flex items-center gap-2">
              <span className="w-8 h-8 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <TrendingUp className="w-4 h-4" />
              </span>
              <span>Prediksi Tingkat Keramaian</span>
            </h3>
            <span
              className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
                isExternalModel
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              {isExternalModel ? 'Model XGBoost Aktif' : 'Mode Fallback Lokal'}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Estimasi total jam tersewa untuk 7 hari ke depan dan peluang keterisian tiap slot operasional{' '}
            <span className="font-mono text-slate-700">06:00 – 23:00 WIB</span>.
          </p>
        </div>

        <div className="flex flex-col items-start sm:items-end gap-1.5 shrink-0">
          <div className="flex items-center gap-2.5">
            <label
              htmlFor="prediction-date-input"
              className="text-xs font-semibold text-slate-600 flex items-center gap-1.5"
            >
              <Calendar className="w-3.5 h-3.5 text-emerald-700" />
              <span>Tanggal:</span>
            </label>
            <input
              id="prediction-date-input"
              type="date"
              min={windowStart || undefined}
              max={windowEnd || undefined}
              value={predictionDate}
              onChange={(e) => handleDateChange(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-2xl px-3.5 py-2 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-600 transition-all"
            />
          </div>
          {windowStart && windowEnd && (
            <span
              className={`text-[11px] ${
                dateLimitNotice ? 'text-amber-700 font-semibold' : 'text-slate-400'
              }`}
            >
              {dateLimitNotice ||
                `Rentang aktif: ${formatTanggalPendek(windowStart)} – ${formatTanggalPendek(windowEnd)} (maks. 7 hari)`}
            </span>
          )}
        </div>
      </div>

      {/* Bagian Utama Prediksi: 2 Kartu Ringkasan + Pill Switcher + Diagram */}
      {isLoadingPrediction ? (
        <div className="p-12 text-center bg-white rounded-3xl border border-slate-200/90 shadow-xs">
          <div className="w-8 h-8 border-4 border-emerald-700 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs text-slate-500 font-medium">Memuat prediksi keramaian dari model...</p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* 2 Kartu Ringkasan: Prediksi Hari Ini & Rata-rata Meleset */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Kartu 1: Prediksi Hari Ini / Tanggal Dipilih */}
            <div className="bg-gradient-to-br from-emerald-700 via-emerald-700 to-emerald-600 text-white p-6 rounded-3xl shadow-sm flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold text-emerald-100/90 uppercase tracking-wider">
                    {isFirstDaySelected ? 'Prediksi Hari Ini' : 'Prediksi Tanggal Dipilih'}
                  </span>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="font-heading text-3xl sm:text-4xl font-extrabold tabular-nums tracking-tight">
                      {selectedDayItem ? `${selectedDayItem.prediksi_jam_tersewa}` : '-'}
                    </span>
                    <span className="text-sm font-semibold text-emerald-100">
                      jam tersewa
                    </span>
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full bg-white/15 text-emerald-50 text-[11px] font-semibold backdrop-blur-xs border border-white/15 shrink-0">
                  {statusHariLabel}
                </span>
              </div>

              <div className="pt-3 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-50/90">
                <span>
                  {selectedDayItem?.hari ? `${selectedDayItem.hari}, ` : ''}
                  {formatTanggalLengkap(selectedDayItem?.tanggal || predictionDate)}
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-white">
                  <Clock className="w-3.5 h-3.5 text-emerald-200" />
                  Puncak: {predictionData?.peakHoursSummary || '-'}
                </span>
              </div>
            </div>

            {/* Kartu 2: Rata-rata Meleset (MAE) */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200/90 shadow-xs flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Rata-rata Meleset
                  </span>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="font-heading text-3xl sm:text-4xl font-extrabold text-slate-900 tabular-nums tracking-tight">
                      ± {maeDisplay}
                    </span>
                    <span className="text-sm font-semibold text-slate-500">
                      jam / hari
                    </span>
                  </div>
                </div>
                <span className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <Target className="w-5 h-5" />
                </span>
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <p className="leading-relaxed">
                  {accuracy?.kalimat_rata_rata ||
                    `Secara rata-rata, prediksi meleset sekitar ${maeDisplay} jam dari kenyataan.`}
                </p>
              </div>
            </div>
          </div>

          {/* Panel Diagram dengan Pill Switcher */}
          <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/90 shadow-xs space-y-6">
            {/* Header Panel + Pill Switcher */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h4 className="font-heading font-bold text-base text-slate-900">
                  {activeChart === 'daily'
                    ? 'Prediksi 7 Hari ke Depan'
                    : 'Tren Keramaian Sepanjang Hari'}
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  {activeChart === 'daily'
                    ? 'Estimasi total jam lapangan tersewa dalam rentang 7 hari ke depan (klik salah satu batang untuk melihat tren per jamnya).'
                    : `Pergerakan peluang keterisian lapangan pada ${
                        selectedDayItem?.hari ? `${selectedDayItem.hari}, ` : ''
                      }${formatTanggalLengkap(predictionDate)} dari pukul 06:00 hingga 23:00 WIB.`}
                </p>
              </div>

              {/* Pill Switcher */}
              <div
                role="tablist"
                aria-label="Pilih kategori diagram prediksi"
                className="inline-flex items-center p-1.5 rounded-full bg-slate-100 border border-slate-200/70 self-start lg:self-auto"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeChart === 'daily'}
                  onClick={() => setActiveChart('daily')}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    activeChart === 'daily'
                      ? 'bg-emerald-700 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>Prediksi 7 Hari ke Depan</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeChart === 'hourly'}
                  onClick={() => setActiveChart('hourly')}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    activeChart === 'hourly'
                      ? 'bg-emerald-700 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>Tren Keramaian Sepanjang Hari</span>
                </button>
              </div>
            </div>

            {/* DIAGRAM 1: Diagram Batang 7 Hari ke Depan */}
            {activeChart === 'daily' && (
              <div className="space-y-4">
                {dailyList.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-500 bg-slate-50 rounded-2xl">
                    Data prediksi 7 hari belum tersedia.
                  </div>
                ) : (
                  <div className="bg-slate-50/70 rounded-3xl p-4 sm:p-6 border border-slate-100">
                    {/* Area Chart Batang */}
                    <div className="relative pt-8 pb-1">
                      {/* Garis Panduan Horizontal (tinggi area plot tepat 200px) */}
                      <div className="absolute inset-x-0 top-8 h-[200px] flex flex-col justify-between pointer-events-none">
                        {[1, 0.75, 0.5, 0.25, 0].map((ratio) => {
                          const tickVal = Math.round(maxDailyHours * ratio);
                          return (
                            <div key={ratio} className="flex items-center gap-2.5">
                              <span className="w-7 text-right text-[10px] font-mono text-slate-400 tabular-nums shrink-0">
                                {tickVal}j
                              </span>
                              <div className="flex-1 border-t border-dashed border-slate-200/90" />
                            </div>
                          );
                        })}
                      </div>

                      {/* Batang 7 Hari (tinggi batang dihitung langsung dalam pixel agar presisi di semua browser) */}
                      <div className="relative z-10 h-[200px] pl-9 pr-1 grid grid-cols-7 gap-2 sm:gap-4 items-end">
                        {dailyList.map((item, idx) => {
                          const jamVal = Number(item.prediksi_jam_tersewa) || 0;
                          const barHeightPx = Math.max(
                            16,
                            Math.min(184, Math.round((jamVal / maxDailyHours) * 184))
                          );
                          const isSelectedDate = item.tanggal === predictionDate;
                          const isHovered = hoveredDayIndex === idx;
                          const isSpecialDay = item.is_weekend === 1 || item.is_libur_nasional === 1;

                          return (
                            <button
                              key={item.tanggal}
                              type="button"
                              onMouseEnter={() => setHoveredDayIndex(idx)}
                              onMouseLeave={() => setHoveredDayIndex(null)}
                              onClick={() => handleSelectDayFromBar(item.tanggal)}
                              title={`Klik untuk lihat tren per jam ${item.hari}, ${formatTanggalPendek(item.tanggal)}`}
                              className="group flex flex-col justify-end items-center focus:outline-none cursor-pointer"
                            >
                              {/* Angka di atas batang */}
                              <span
                                className={`mb-1.5 text-[11px] sm:text-xs font-mono font-bold tabular-nums transition-all ${
                                  isSelectedDate || isHovered
                                    ? 'text-emerald-800 scale-105'
                                    : 'text-slate-600'
                                }`}
                              >
                                {jamVal}j
                              </span>

                              {/* Batang */}
                              <div
                                style={{ height: `${barHeightPx}px` }}
                                className={`w-full max-w-[52px] rounded-t-2xl rounded-b-lg transition-all duration-300 ${
                                  isSelectedDate
                                    ? 'bg-gradient-to-t from-emerald-800 via-emerald-700 to-emerald-500 shadow-md shadow-emerald-700/20 ring-2 ring-emerald-700/25 ring-offset-2 ring-offset-slate-50'
                                    : isSpecialDay
                                    ? 'bg-gradient-to-t from-emerald-700 to-emerald-400 group-hover:from-emerald-800 group-hover:to-emerald-500'
                                    : 'bg-gradient-to-t from-emerald-600/80 to-emerald-300/90 group-hover:from-emerald-700 group-hover:to-emerald-400'
                                }`}
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Label Hari & Tanggal di Bawah Batang */}
                    <div className="pl-9 pr-1 mt-3 grid grid-cols-7 gap-2 sm:gap-4">
                      {dailyList.map((item) => {
                        const isSelectedDate = item.tanggal === predictionDate;
                        const isSpecialDay = item.is_weekend === 1 || item.is_libur_nasional === 1;
                        return (
                          <button
                            key={`${item.tanggal}-label`}
                            type="button"
                            onClick={() => handleSelectDayFromBar(item.tanggal)}
                            className={`py-2 px-1 rounded-2xl text-center transition-colors cursor-pointer ${
                              isSelectedDate
                                ? 'bg-emerald-700 text-white shadow-xs'
                                : 'hover:bg-white text-slate-700'
                            }`}
                          >
                            <span className="block text-xs font-bold leading-tight">
                              {NAMA_HARI_PENDEK[item.hari] || item.hari}
                            </span>
                            <span
                              className={`block text-[10px] mt-0.5 tabular-nums ${
                                isSelectedDate ? 'text-emerald-100' : 'text-slate-400'
                              }`}
                            >
                              {formatTanggalPendek(item.tanggal)}
                            </span>
                            {isSpecialDay && (
                              <span
                                className={`inline-block mt-1 w-1.5 h-1.5 rounded-full ${
                                  isSelectedDate ? 'bg-emerald-200' : 'bg-emerald-600'
                                }`}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Legenda Singkat */}
                    <div className="mt-4 pt-3 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <div className="flex flex-wrap items-center gap-4">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-700" />
                          <span>Akhir Pekan / Libur Nasional</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                          <span>Hari Kerja</span>
                        </span>
                      </div>
                      <span className="text-emerald-700 font-semibold">
                        Tip: Klik hari untuk buka tren per jam
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* DIAGRAM 2: Tren Keramaian Sepanjang Hari (Pure SVG Area Chart) */}
            {activeChart === 'hourly' && (
              <div className="space-y-4">
                {hourlyChartGeometry.points.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-500 bg-slate-50 rounded-2xl">
                    Data tren keramaian per jam belum tersedia.
                  </div>
                ) : (
                  <div className="bg-slate-50/70 rounded-3xl p-4 sm:p-6 border border-slate-100 space-y-4">
                    {/* Bar Sorotan Jam Aktif / Puncak */}
                    {activeHourlyPoint && (
                      <div className="bg-white rounded-2xl px-4 py-3 border border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 font-mono text-xs font-bold tabular-nums">
                            {activeHourlyPoint.timeLabel} WIB
                          </span>
                          <span
                            className={`px-2.5 py-1 rounded-full border text-[11px] font-bold ${getLevelBadgeStyle(
                              activeHourlyPoint.scorePercent
                            )}`}
                          >
                            {activeHourlyPoint.level}
                          </span>
                          {activeHourlyPoint.isBooked && (
                            <span className="px-2.5 py-1 rounded-full bg-slate-900 text-white text-[10px] font-bold">
                              Sudah Terisi
                            </span>
                          )}
                        </div>
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-xs text-slate-500">Peluang terisi:</span>
                          <span className="font-heading text-lg font-extrabold text-emerald-700 tabular-nums">
                            {activeHourlyPoint.scorePercent}%
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Grafik Garis & Area SVG */}
                    <div className="w-full overflow-x-auto">
                      <svg
                        viewBox={`0 0 ${hourlyChartGeometry.width} ${hourlyChartGeometry.height}`}
                        className="w-full min-w-[540px] h-auto select-none"
                        role="img"
                        aria-label="Grafik tren keramaian sepanjang hari dari jam 06:00 sampai 23:00"
                      >
                        <defs>
                          <linearGradient id="lasdoHourlyAreaGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#059669" stopOpacity="0.30" />
                            <stop offset="75%" stopColor="#059669" stopOpacity="0.06" />
                            <stop offset="100%" stopColor="#059669" stopOpacity="0.00" />
                          </linearGradient>
                        </defs>

                        {/* Grid Horizontal & Label Persen */}
                        {[0, 25, 50, 75, 100].map((val) => {
                          const y =
                            hourlyChartGeometry.padTop +
                            hourlyChartGeometry.plotH -
                            (val / 100) * hourlyChartGeometry.plotH;
                          return (
                            <g key={val}>
                              <line
                                x1={hourlyChartGeometry.padLeft}
                                y1={y}
                                x2={hourlyChartGeometry.width - hourlyChartGeometry.padRight}
                                y2={y}
                                stroke="#e2e8f0"
                                strokeDasharray={val === 0 ? '0' : '4 4'}
                                strokeWidth="1"
                              />
                              <text
                                x={hourlyChartGeometry.padLeft - 10}
                                y={y + 3.5}
                                textAnchor="end"
                                className="fill-slate-400 text-[10px] font-mono"
                              >
                                {val}%
                              </text>
                            </g>
                          );
                        })}

                        {/* Area Gradien di Bawah Garis */}
                        <path d={hourlyChartGeometry.areaPath} fill="url(#lasdoHourlyAreaGrad)" />

                        {/* Garis Utama Tren */}
                        <path
                          d={hourlyChartGeometry.linePath}
                          fill="none"
                          stroke="#047857"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />

                        {/* Garis Vertikal Penanda Titik Aktif */}
                        {activeHourlyPoint && (
                          <line
                            x1={activeHourlyPoint.x}
                            y1={hourlyChartGeometry.padTop}
                            x2={activeHourlyPoint.x}
                            y2={hourlyChartGeometry.baselineY}
                            stroke="#047857"
                            strokeOpacity="0.3"
                            strokeDasharray="3 3"
                            strokeWidth="1.5"
                          />
                        )}

                        {/* Titik & Area Interaktif Per Jam */}
                        {hourlyChartGeometry.points.map((pt) => {
                          const isActive = activeHourlyPoint?.hour === pt.hour;
                          const showXLabel = pt.idx % 2 === 0 || pt.idx === hourlyChartGeometry.points.length - 1;
                          return (
                            <g
                              key={pt.hour}
                              className="cursor-pointer"
                              onMouseEnter={() => setSelectedHourIndex(pt.idx)}
                              onClick={() => setSelectedHourIndex(pt.idx)}
                            >
                              {/* Area klik/hover transparan agar mudah disentuh */}
                              <rect
                                x={pt.x - 18}
                                y={hourlyChartGeometry.padTop}
                                width={36}
                                height={hourlyChartGeometry.plotH + 28}
                                fill="transparent"
                              />
                              {isActive && (
                                <circle
                                  cx={pt.x}
                                  cy={pt.y}
                                  r="9"
                                  fill="#10b981"
                                  fillOpacity="0.22"
                                />
                              )}
                              <circle
                                cx={pt.x}
                                cy={pt.y}
                                r={isActive ? '5.5' : '3.5'}
                                fill={isActive ? '#047857' : '#ffffff'}
                                stroke="#047857"
                                strokeWidth={isActive ? '2.5' : '2'}
                              />
                              {showXLabel && (
                                <text
                                  x={pt.x}
                                  y={hourlyChartGeometry.baselineY + 20}
                                  textAnchor="middle"
                                  className={`text-[10px] font-mono ${
                                    isActive ? 'fill-emerald-800 font-bold' : 'fill-slate-500'
                                  }`}
                                >
                                  {String(pt.hour).padStart(2, '0')}:00
                                </text>
                              )}
                            </g>
                          );
                        })}
                      </svg>
                    </div>

                    {/* Ringkasan Kaki Grafik Tren */}
                    <div className="pt-2 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span>Arahkan kursor atau klik titik jam pada grafik untuk melihat detail peluang.</span>
                      {peakHourItem && (
                        <span className="font-semibold text-emerald-700">
                          Puncak tertinggi: {peakHourItem.timeLabel} ({peakHourItem.scorePercent}% • {peakHourItem.level})
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Interactive Testers (Uji Validasi Jam & Intent Classifier milik Yovan) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Hour Validation Tester */}
        <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/90 shadow-xs space-y-4">
          <div>
            <h4 className="font-heading font-bold text-sm text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>Uji Validasi Jam Operasional</span>
            </h4>
            <p className="text-xs text-slate-500 mt-1">
              Menguji penolakan API untuk jam di luar rentang operasional{' '}
              <span className="font-mono">06:00 – 23:00</span>.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="test-hour-input" className="sr-only">
              Jam yang diuji
            </label>
            <input
              id="test-hour-input"
              type="number"
              placeholder="Misal 24 atau 19"
              value={testHour}
              onChange={(e) => setTestHour(e.target.value)}
              className="flex-1 bg-slate-50 border border-slate-200 rounded-2xl px-3.5 py-2 text-xs font-mono text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-600"
            />
            <button
              type="button"
              onClick={onTestHourValidation}
              disabled={isTestingHour}
              className="px-4 py-2 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shrink-0 transition-colors cursor-pointer"
            >
              {isTestingHour ? 'Menguji...' : 'Uji Jam'}
            </button>
          </div>

          {hourValidationResult && (
            <div
              className={`p-3.5 rounded-2xl border text-xs space-y-1 ${
                hourValidationResult.status === 400
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-slate-50 border-slate-200 text-slate-800'
              }`}
            >
              <div className="flex items-center justify-between font-bold">
                <span>Status HTTP:</span>
                <span className="font-mono">
                  {hourValidationResult.status}{' '}
                  {hourValidationResult.status === 400 ? '(Ditolak Sesuai Aturan)' : 'OK'}
                </span>
              </div>
              <p className="text-[11px] leading-relaxed">
                {hourValidationResult.message ||
                  `Jam ${testHour}:00 valid — ${hourValidationResult.data?.specificHour?.level} (${hourValidationResult.data?.specificHour?.scorePercent}%)`}
              </p>
            </div>
          )}
        </div>

        {/* Intent Classifier Tester */}
        <div className="bg-zinc-900 text-zinc-100 p-5 sm:p-6 rounded-3xl border border-zinc-800 shadow-xs space-y-4">
          <div>
            <h4 className="font-heading font-bold text-sm text-white flex items-center gap-2">
              <MessageSquareText className="w-4 h-4 text-emerald-400" />
              <span>Penguji Klasifikasi Maksud Pesan (Intent Classification)</span>
            </h4>
            <p className="text-xs text-zinc-400 mt-1">
              Mendeteksi maksud pesan, tingkat keyakinan, top-3 kandidat, keputusan routing, dan ekstraksi entitas dari FastAPI Intent Service.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              'Lapangan kosong jam 19.00 malam ini?',
              'Bisa bayar pakai QRIS?',
              'Cek status pembayaran booking LFF-2611-001',
              'Saya mau booking lapangan A besok jam 20.00',
              'Cuaca hari ini bagaimana?',
            ].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setIntentInput(sample)}
                className="text-[11px] px-3 py-1 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 transition-colors cursor-pointer"
              >
                {sample}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="intent-test-input" className="sr-only">
              Contoh pesan pelanggan
            </label>
            <input
              id="intent-test-input"
              type="text"
              placeholder="Ketik contoh pesan pelanggan..."
              value={intentInput}
              onChange={(e) => setIntentInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !isClassifying) onTestIntent();
              }}
              className="flex-1 bg-zinc-950 border border-zinc-700 rounded-2xl px-3.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <button
              type="button"
              onClick={onTestIntent}
              disabled={isClassifying}
              className="px-4 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold shrink-0 transition-colors cursor-pointer"
            >
              {isClassifying ? 'Memproses...' : 'Analisis'}
            </button>
          </div>

          {intentResult && (
            <div className="p-4 rounded-2xl bg-zinc-950 border border-zinc-800 text-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-zinc-400">Intent:</span>
                  <span className="font-mono font-bold text-emerald-400">
                    {intentResult.intent}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {intentResult.intent === 'komplain' &&
                    (intentResult.urgency || intentResult.sentiment?.urgency) && (
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase ${
                          (intentResult.urgency || intentResult.sentiment?.urgency) === 'tinggi'
                            ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                            : (intentResult.urgency || intentResult.sentiment?.urgency) === 'sedang'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        }`}
                      >
                        urgensi: {intentResult.urgency || intentResult.sentiment?.urgency}
                        {intentResult.sentiment?.confidence
                          ? ` (${(Number(intentResult.sentiment.confidence) * 100).toFixed(0)}%)`
                          : ''}
                      </span>
                    )}
                  {intentResult.route && (
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase ${
                        intentResult.route === 'action'
                          ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                          : intentResult.route === 'faq'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : intentResult.route === 'clarification'
                          ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                          : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                      }`}
                    >
                      route: {intentResult.route}
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400">Keyakinan (Confidence):</span>
                  <span className="font-mono font-bold text-zinc-100 tabular-nums">
                    {(Number(intentResult.confidence || 0) * 100).toFixed(1)}%
                  </span>
                </div>
                <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, Math.round(Number(intentResult.confidence || 0) * 100))}%`,
                    }}
                  />
                </div>
              </div>

              {Array.isArray(intentResult.candidates) && intentResult.candidates.length > 0 && (
                <div className="pt-2 border-t border-zinc-800 space-y-1.5">
                  <span className="text-[11px] text-zinc-400 block">Top-3 Kandidat:</span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                    {intentResult.candidates.map((c, idx) => (
                      <div
                        key={`${c.intent}-${idx}`}
                        className="px-2.5 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-between font-mono text-[11px]"
                      >
                        <span className="text-zinc-300 truncate">{c.intent}</span>
                        <span className="text-emerald-400 ml-1">
                          {(Number(c.confidence || 0) * 100).toFixed(1)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {intentResult.entities && Object.keys(intentResult.entities).length > 0 && (
                <div className="pt-2 border-t border-zinc-800 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-zinc-400">Entitas:</span>
                  {Object.entries(intentResult.entities).map(([key, val]) => (
                    <span
                      key={key}
                      className="px-2.5 py-0.5 rounded-full bg-zinc-900 border border-zinc-700 font-mono text-[11px] text-zinc-200"
                    >
                      {key}: <strong className="text-emerald-400">{val}</strong>
                    </span>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
                <span>
                  Sumber:{' '}
                  <strong className="text-zinc-200">{intentResult.source || 'external_ml_api'}</strong>
                  {intentResult.modelType ? ` (${intentResult.modelType})` : ''}
                </span>
                {intentResult.lowConfidence && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-mono text-[10px]">
                    lowConfidence
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Ringkasan Perbandingan Performa Model (Sesuai Hasil Evaluasi XGBoost Terbaru) */}
      <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/90 shadow-xs space-y-5">
        <div>
          <h4 className="font-heading font-bold text-sm text-slate-900">
            Perbandingan Performa Model Prediksi
          </h4>
          <p className="text-xs text-slate-500 mt-0.5">
            Metrik evaluasi asli dari model time series harian (regresi) dan per jam (klasifikasi).
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Tabel 1: Model Harian */}
          <div className="rounded-2xl border border-slate-200/80 overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200/80 text-xs font-bold text-slate-700">
              Model Harian (Total Jam Tersewa / Hari)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-white text-slate-500 border-b border-slate-100 font-semibold">
                  <tr>
                    <th className="px-4 py-2.5">Model</th>
                    <th className="px-4 py-2.5 text-right">MAE (Jam)</th>
                    <th className="px-4 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  <tr className="bg-emerald-50/40">
                    <td className="px-4 py-3 font-sans font-bold text-slate-900">
                      {modelHarianUtama?.nama || 'XGBoost Regressor (Model Utama)'}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-700">
                      {modelHarianUtama?.mae ?? 1.091}
                    </td>
                    <td className="px-4 py-3 text-right font-sans font-semibold text-emerald-700">
                      Aktif
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-sans font-medium text-slate-600">
                      {modelHarianPembanding?.nama || 'AutoARIMA (Pembanding)'}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600">
                      {modelHarianPembanding?.mae ?? 2.42}
                    </td>
                    <td className="px-4 py-3 text-right font-sans text-slate-400">Pembanding</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Tabel 2: Model Per Jam */}
          <div className="rounded-2xl border border-slate-200/80 overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200/80 text-xs font-bold text-slate-700">
              Model Per Jam (Peluang Keterisian Slot)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-white text-slate-500 border-b border-slate-100 font-semibold">
                  <tr>
                    <th className="px-4 py-2.5">Model</th>
                    <th className="px-4 py-2.5 text-right">Accuracy</th>
                    <th className="px-4 py-2.5 text-right">Brier</th>
                    <th className="px-4 py-2.5 text-right">ROC-AUC</th>
                    <th className="px-4 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  <tr className="bg-emerald-50/40">
                    <td className="px-4 py-3 font-sans font-bold text-slate-900">
                      {modelJamUtama?.nama || 'XGBoost Classifier (Model Utama)'}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-700">
                      {modelJamUtama?.accuracy ?? 0.8103}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-700">
                      {modelJamUtama?.brier_score ?? 0.1423}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-700">
                      {modelJamUtama?.roc_auc ?? 0.8298}
                    </td>
                    <td className="px-4 py-3 text-right font-sans font-semibold text-emerald-700">
                      Aktif
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-sans font-medium text-slate-600">
                      {modelJamPembanding?.nama || 'Logistic Regression (Pembanding)'}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600">
                      {modelJamPembanding?.accuracy ?? 0.7048}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600">
                      {modelJamPembanding?.brier_score ?? 0.1766}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600">
                      {modelJamPembanding?.roc_auc ?? 0.7669}
                    </td>
                    <td className="px-4 py-3 text-right font-sans text-slate-400">Pembanding</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
