const API_URL = "http://127.0.0.1:8000";
const NAMA_HARI = ["Minggu","Senin","Selasa","Rabu","Kamis","Jumat","Sabtu"];
const NAMA_BULAN = ["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];

let chartHourlyLineInstance = null;
let chartBarInstance = null;
// Tidak ada bar yang disorot/dipilih secara default (-1)
let indexAktifHarian = -1;
let indexDisorot = -1;

function parseTanggalLokal(iso) {
  const [y,m,d] = iso.split("-").map(Number);
  return new Date(y, m-1, d);
}
function namaHari(iso) { return NAMA_HARI[parseTanggalLokal(iso).getDay()]; }
function tanggalPendek(iso) {
  const dt = parseTanggalLokal(iso);
  return `${String(dt.getDate()).padStart(2,"0")} ${NAMA_BULAN[dt.getMonth()]}`;
}

function buatGradienVertikal(context) {
  const area = context.chart.chartArea;
  if (!area) return '#BBE5CC';
  const gradient = context.chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
  gradient.addColorStop(0, '#4F9D6E');
  gradient.addColorStop(1, '#DCEFE2');
  return gradient;
}

// Gradien area ala grafik saham / kurs dollar ke rupiah
function buatGradienAreaSaham(context) {
  const area = context.chart.chartArea;
  if (!area) return 'rgba(21, 128, 61, 0.14)';
  const gradient = context.chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
  gradient.addColorStop(0, 'rgba(21, 128, 61, 0.28)');
  gradient.addColorStop(0.75, 'rgba(21, 128, 61, 0.05)');
  gradient.addColorStop(1, 'rgba(21, 128, 61, 0.00)');
  return gradient;
}

// ---- Muat & render grafik GARIS/AREA ala saham untuk SEMUA JAM OPERASIONAL ----
async function muatTrenHarianPerJam(hariKe = 0) {
  const subEl = document.getElementById('subJamRamai');
  const noteEl = document.getElementById('noteJamRamai');
  try {
    const res = await fetch(`${API_URL}/forecast-hourly?hari_ke=${hariKe}`);
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || "Model per jam belum siap");
    }
    const data = await res.json();
    const semuaJam = data.semua_jam;
    const puncak = data.top_jam_teramai[0];

    const labelHari = hariKe === 0 ? "Hari Ini" : namaHari(data.tanggal);
    const jamBuka = semuaJam[0].label_jam;
    const jamTutup = semuaJam[semuaJam.length - 1].label_jam;
    subEl.textContent = `${labelHari}, ${tanggalPendek(data.tanggal)} (${jamBuka} – ${jamTutup})`;
    noteEl.textContent = `Puncak tertinggi: ${puncak.rentang_jam} (${puncak.persen}% • ${puncak.tingkat_keramaian})`;

    const labels = semuaJam.map(j => j.label_jam);
    const values = semuaJam.map(j => j.persen);

    if (chartHourlyLineInstance) {
      chartHourlyLineInstance.data.labels = labels;
      chartHourlyLineInstance.data.datasets[0].data = values;
      chartHourlyLineInstance.data.datasets[0].metaJam = semuaJam;
      chartHourlyLineInstance.update();
      return;
    }

    chartHourlyLineInstance = new Chart(document.getElementById('chartHourlyLine'), {
      type: 'line',
      data: {
        labels: labels,
        datasets: [{
          data: values,
          metaJam: semuaJam,
          borderColor: '#15803D',
          borderWidth: 2.2,
          backgroundColor: buatGradienAreaSaham,
          fill: true,
          tension: 0.22,
          pointRadius: 0,
          pointHitRadius: 12,
          pointHoverRadius: 5,
          pointHoverBackgroundColor: '#15803D',
          pointHoverBorderColor: '#FFFFFF',
          pointHoverBorderWidth: 2,
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
          mode: 'index',
          intersect: false
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0F172A',
            displayColors: false,
            callbacks: {
              title: (items) => {
                const item = items[0];
                const meta = item.dataset.metaJam[item.dataIndex];
                return meta ? meta.rentang_jam : item.label;
              },
              label: (item) => {
                const meta = item.dataset.metaJam[item.dataIndex];
                return `Peluang ramai: ${item.parsed.y}% (${meta.tingkat_keramaian})`;
              }
            }
          }
        },
        scales: {
          y: {
            beginAtZero: true,
            suggestedMax: 100,
            grid: { color: '#F1F5F9' },
            ticks: {
              color: '#64748B',
              font: { size: 10.5 },
              callback: (val) => val + '%'
            }
          },
          x: {
            grid: { display: false },
            ticks: {
              color: '#334155',
              font: { size: 10.5 },
              maxRotation: 0,
              autoSkip: true,
              maxTicksLimit: 7
            }
          }
        }
      }
    });
  } catch (err) {
    subEl.textContent = "Data per jam belum tersedia";
    noteEl.textContent = err.message;
  }
}

function pilihHari(idx) {
  indexAktifHarian = idx;
  indexDisorot = idx;
  document.querySelectorAll('#dayStrip .col').forEach((el, i) => {
    el.classList.toggle('selected', i === idx);
  });
  if (chartBarInstance) chartBarInstance.update('none');
  muatTrenHarianPerJam(idx);
}

async function muatDashboard() {
  const statusEl = document.getElementById('statusKoneksi');
  try {
    const resForecast = await fetch(`${API_URL}/forecast`);
    if (!resForecast.ok) throw new Error("Gagal ambil /forecast");
    const dataForecast = await resForecast.json();
    const hari7 = dataForecast.prediksi_7_hari;

    document.getElementById('prediksiHariIni').textContent =
      dataForecast.prediksi_hari_ini.prediksi_jam_tersewa + " jam";
    document.getElementById('prediksiHariIniSub').textContent =
      namaHari(dataForecast.prediksi_hari_ini.tanggal) + ", " + tanggalPendek(dataForecast.prediksi_hari_ini.tanggal);

    // ---- Akurasi ----
    const resAkurasi = await fetch(`${API_URL}/akurasi`);
    if (!resAkurasi.ok) throw new Error("Gagal ambil /akurasi");
    const dataAkurasi = await resAkurasi.json();
    const p = dataAkurasi.penjelasan;
    document.getElementById('rataRataMeleset').textContent = p.rata_rata_meleset_jam + " jam";
    document.getElementById('rataRataMelesetSub').textContent = p.kalimat_rata_rata;
    document.getElementById('melesetTerburuk').textContent = p.meleset_terburuk_perkiraan_jam + " jam";
    document.getElementById('melesetTerburukSub').textContent = p.kalimat_terburuk;

    // ---- Warna bar harian: tanpa default bold ----
    const warnaBold = '#15803D';

    function warnaBar(context) {
      if (context.dataIndex === indexDisorot) return warnaBold;
      return buatGradienVertikal(context);
    }

    // ---- Bar chart 7 hari ----
    chartBarInstance = new Chart(document.getElementById('chartBar'), {
      type: 'bar',
      data: {
        labels: hari7.map(d => namaHari(d.tanggal)),
        datasets: [{
          data: hari7.map(d => d.prediksi_jam_tersewa),
          backgroundColor: warnaBar,
          borderRadius: 6,
          maxBarThickness: 42,
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { backgroundColor: '#0F172A' } },
        scales: {
          y: { beginAtZero: true, grid: { color: '#F1F5F9' }, ticks: { color: '#64748B', font: { size: 11 } } },
          x: { grid: { display: false }, ticks: { display: false } }
        },
        onHover: (evt, elements, chart) => {
          evt.native.target.style.cursor = elements.length ? 'pointer' : 'default';
          const idxBaru = elements.length ? elements[0].index : indexAktifHarian;
          if (idxBaru !== indexDisorot) {
            indexDisorot = idxBaru;
            chart.update('none');
          }
        },
        onClick: (evt, elements) => {
          if (elements.length) {
            pilihHari(elements[0].index);
          }
        }
      }
    });

    document.getElementById('chartBar').addEventListener('mouseleave', () => {
      if (indexDisorot !== indexAktifHarian) {
        indexDisorot = indexAktifHarian;
        chartBarInstance.update('none');
      }
    });

    // ---- Strip hari/tanggal custom di bawah chart (tanpa default warna oranye) ----
    const stripHTML = hari7.map((d, i) => `
      <div class="col" data-idx="${i}">
        <div class="nama">${namaHari(d.tanggal).slice(0,3)}</div>
        <div class="tgl">${tanggalPendek(d.tanggal)}</div>
      </div>`).join("");
    const stripEl = document.getElementById('dayStrip');
    stripEl.innerHTML = stripHTML;
    stripEl.querySelectorAll('.col').forEach(col => {
      col.addEventListener('click', () => {
        pilihHari(Number(col.dataset.idx));
      });
    });

    // ---- Donut chart: proporsi tiap hari dalam total minggu ----
    const paletDonut = ['#15803D','#4F9D6E','#0F172A','#334155','#64748B','#CBD5E1','#BBE5CC'];
    new Chart(document.getElementById('chartDonut'), {
      type: 'doughnut',
      data: {
        labels: hari7.map(d => namaHari(d.tanggal)),
        datasets: [{
          data: hari7.map(d => d.prediksi_jam_tersewa),
          backgroundColor: paletDonut,
          borderColor: '#FFFFFF',
          borderWidth: 2,
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '62%',
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 }, color: '#334155', padding: 8 } }
        }
      }
    });

    // ---- Grafik garis/area ala saham untuk seluruh jam operasional (Hari Ini) ----
    await muatTrenHarianPerJam(0);

    // ---- Tabel rincian mingguan ----
    const barisMingguan = hari7.map((d, i) => `
      <tr data-idx="${i}">
        <td>${namaHari(d.tanggal)}</td>
        <td>${tanggalPendek(d.tanggal)}</td>
        <td>${d.prediksi_jam_tersewa} jam</td>
      </tr>`).join("");
    const tbodyMingguan = document.getElementById('isiTabelMingguan');
    tbodyMingguan.innerHTML = barisMingguan;
    tbodyMingguan.querySelectorAll('tr').forEach(tr => {
      tr.addEventListener('click', () => {
        pilihHari(Number(tr.dataset.idx));
      });
    });

    statusEl.textContent = "Terhubung ke API: " + API_URL;

  } catch (err) {
    statusEl.textContent = "Gagal menghubungi API. Pastikan uvicorn sudah jalan. Detail: " + err.message;
  }
}

muatDashboard();
