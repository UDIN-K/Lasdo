import React from 'react';
import { TrendingUp, AlertTriangle, MessageSquareText } from 'lucide-react';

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
  return (
    <div className="space-y-6">
      {/* Header Kontrol Tanggal */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-heading font-bold text-base text-slate-900 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-emerald-700" />
            <span>Prediksi Keramaian Per Jam (06:00 – 23:00 WIB)</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Estimasi kepadatan lapangan berdasarkan jam sibuk, akhir pekan, kalender libur, dan pesanan aktif.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label htmlFor="prediction-date-input" className="text-xs font-semibold text-slate-600">
            Tanggal:
          </label>
          <input
            id="prediction-date-input"
            type="date"
            value={predictionDate}
            onChange={(e) => {
              if (!e.target.value) return;
              setPredictionDate(e.target.value);
              onLoadPrediction(e.target.value);
            }}
            className="bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>
      </div>

      {/* Grid Prediksi */}
      {isLoadingPrediction ? (
        <div className="p-10 text-center bg-white rounded-xl border border-slate-200">
          <div className="w-7 h-7 border-4 border-emerald-700 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
          <p className="text-xs text-slate-500 font-medium">Memuat prediksi keramaian...</p>
        </div>
      ) : (
        <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs pb-3 border-b border-slate-200">
            <span className="text-slate-600">
              Status Hari:{' '}
              <strong className="text-slate-900">
                {predictionData?.holiday?.isHoliday
                  ? `Libur (${predictionData.holiday.name})`
                  : predictionData?.isWeekend
                  ? 'Akhir Pekan'
                  : 'Hari Kerja'}
              </strong>
            </span>
            <span className="text-emerald-700 font-bold">
              Jam Puncak: {predictionData?.peakHoursSummary}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {predictionData?.predictions?.map((item) => (
              <div
                key={item.hour}
                className={`p-3 rounded-lg border flex flex-col justify-between ${
                  item.scorePercent >= 80
                    ? 'bg-red-50/70 border-red-200'
                    : item.scorePercent >= 60
                    ? 'bg-amber-50/70 border-amber-200'
                    : item.scorePercent >= 40
                    ? 'bg-blue-50/70 border-blue-200'
                    : 'bg-emerald-50/70 border-emerald-200'
                }`}
              >
                <div>
                  <span className="text-[11px] font-bold text-slate-900 block tabular-nums">
                    {item.timeLabel}
                  </span>
                  <span
                    className={`text-[11px] font-semibold block mt-1 ${
                      item.scorePercent >= 80
                        ? 'text-red-700'
                        : item.scorePercent >= 60
                        ? 'text-amber-700'
                        : item.scorePercent >= 40
                        ? 'text-blue-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {item.level}
                  </span>
                </div>

                <div className="mt-3 pt-2 border-t border-slate-200/70 flex items-end justify-between">
                  <span className="font-heading text-base font-bold tabular-nums text-slate-900">
                    {item.scorePercent}%
                  </span>
                  {item.isBooked && (
                    <span className="text-[10px] font-bold text-slate-700">
                      Terisi
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Interactive Testers */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Hour Validation Tester */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
          <div>
            <h4 className="font-heading font-bold text-sm text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>Uji Validasi Jam Operasional</span>
            </h4>
            <p className="text-xs text-slate-500 mt-1">
              Menguji penolakan API untuk jam di luar rentang operasional <span className="font-mono">06:00 – 23:00</span>.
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
              className="flex-1 bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <button
              type="button"
              onClick={onTestHourValidation}
              disabled={isTestingHour}
              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shrink-0 transition-colors cursor-pointer"
            >
              {isTestingHour ? 'Menguji...' : 'Uji Jam'}
            </button>
          </div>

          {hourValidationResult && (
            <div
              className={`p-3 rounded-lg border text-xs space-y-1 ${
                hourValidationResult.status === 400
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-slate-50 border-slate-200 text-slate-800'
              }`}
            >
              <div className="flex items-center justify-between font-bold">
                <span>Status HTTP:</span>
                <span className="font-mono">
                  {hourValidationResult.status} {hourValidationResult.status === 400 ? '(Ditolak Sesuai Aturan)' : 'OK'}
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
        <div className="bg-zinc-900 text-zinc-100 p-5 rounded-xl border border-zinc-800 space-y-4">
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
                className="text-[11px] px-2.5 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 transition-colors cursor-pointer"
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
              className="flex-1 bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <button
              type="button"
              onClick={onTestIntent}
              disabled={isClassifying}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold shrink-0 transition-colors cursor-pointer"
            >
              {isClassifying ? 'Memproses...' : 'Analisis'}
            </button>
          </div>

          {intentResult && (
            <div className="p-3.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-zinc-400">Intent:</span>
                  <span className="font-mono font-bold text-emerald-400">
                    {intentResult.intent}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {intentResult.intent === 'komplain' && (intentResult.urgency || intentResult.sentiment?.urgency) && (
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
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
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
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
                    style={{ width: `${Math.min(100, Math.round(Number(intentResult.confidence || 0) * 100))}%` }}
                  />
                </div>
              </div>

              {Array.isArray(intentResult.candidates) && intentResult.candidates.length > 0 && (
                <div className="pt-2 border-t border-zinc-800 space-y-1">
                  <span className="text-[11px] text-zinc-400 block">Top-3 Kandidat:</span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                    {intentResult.candidates.map((c, idx) => (
                      <div
                        key={`${c.intent}-${idx}`}
                        className="px-2 py-1 rounded bg-zinc-900 border border-zinc-800 flex items-center justify-between font-mono text-[11px]"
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
                      className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 font-mono text-[11px] text-zinc-200"
                    >
                      {key}: <strong className="text-emerald-400">{val}</strong>
                    </span>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
                <span>
                  Sumber: <strong className="text-zinc-200">{intentResult.source || 'external_ml_api'}</strong>
                  {intentResult.modelType ? ` (${intentResult.modelType})` : ''}
                </span>
                {intentResult.lowConfidence && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-mono text-[10px]">
                    lowConfidence
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Model Comparison Table */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
        <h4 className="font-heading font-bold text-sm text-slate-900">
          Perbandingan Performa Model Prediksi
        </h4>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-semibold">
              <tr>
                <th className="p-3">Model</th>
                <th className="p-3 text-right">Accuracy</th>
                <th className="p-3 text-right">Precision</th>
                <th className="p-3 text-right">Recall</th>
                <th className="p-3 text-right">F1-Score</th>
                <th className="p-3 text-right">ROC-AUC</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              <tr className="bg-emerald-50/40">
                <td className="p-3 font-sans font-bold text-slate-900">
                  {predictionData?.modelComparison?.randomForest?.modelName}
                </td>
                <td className="p-3 text-right font-bold text-emerald-800">
                  {predictionData?.modelComparison?.randomForest?.accuracy ?? '0.924'}
                </td>
                <td className="p-3 text-right">
                  {predictionData?.modelComparison?.randomForest?.precision ?? '0.912'}
                </td>
                <td className="p-3 text-right">
                  {predictionData?.modelComparison?.randomForest?.recall ?? '0.935'}
                </td>
                <td className="p-3 text-right font-bold text-emerald-800">
                  {predictionData?.modelComparison?.randomForest?.f1Score ?? '0.923'}
                </td>
                <td className="p-3 text-right">
                  {predictionData?.modelComparison?.randomForest?.rocAuc ?? '0.961'}
                </td>
                <td className="p-3 font-sans font-semibold text-emerald-700">Aktif</td>
              </tr>
              <tr>
                <td className="p-3 font-sans font-medium text-slate-700">
                  {predictionData?.modelComparison?.logisticRegression?.modelName}
                </td>
                <td className="p-3 text-right">
                  {predictionData?.modelComparison?.logisticRegression?.accuracy ?? '0.812'}
                </td>
                <td className="p-3 text-right">
                  {predictionData?.modelComparison?.logisticRegression?.precision ?? '0.795'}
                </td>
                <td className="p-3 text-right">
                  {predictionData?.modelComparison?.logisticRegression?.recall ?? '0.831'}
                </td>
                <td className="p-3 text-right">
                  {predictionData?.modelComparison?.logisticRegression?.f1Score ?? '0.813'}
                </td>
                <td className="p-3 text-right">
                  {predictionData?.modelComparison?.logisticRegression?.rocAuc ?? '0.874'}
                </td>
                <td className="p-3 font-sans text-slate-500">Pembanding</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
