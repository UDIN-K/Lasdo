const fs = require('fs');
const path = require('path');
const { isWeekend, getHolidayInfo } = require('../utils/holidayHelper');
const { OPERATIONAL_HOURS, BUSINESS_INFO } = require('../config/constants');
const { sdk, TABLES, listAll } = require('../db/tablesdb');
const { getDailySchedule } = require('./scheduleService');
const { lookupBooking } = require('./bookingService');
const { getPricing } = require('./pricingService');

const INTENT_API_TIMEOUT_MS = 5000;
const GEMINI_API_TIMEOUT_MS = 20000;
const MAX_MESSAGE_LENGTH = 500;
const FALLBACK_LOG_PATH = path.join(__dirname, '../../logs/chatbot_fallback.jsonl');

function maskSensitiveMessage(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .replace(/\bLFF-\d{4}-\d{3}\b/gi, '__BOOKING_CODE__')
    .replace(/(?:\+?62|0)[\s-]?8[\d\s-]{6,12}\d/g, '__PHONE__')
    .trim();
}

function appendFallbackLog(rawMessage, response) {
  if (!response) return;
  const shouldLog =
    Boolean(response.lowConfidence) ||
    response.route === 'clarification' ||
    response.route === 'fallback';
  if (!shouldLog) return;

  try {
    fs.mkdirSync(path.dirname(FALLBACK_LOG_PATH), { recursive: true });
    const entry = {
      timestamp: new Date().toISOString(),
      message: maskSensitiveMessage(rawMessage),
      intent: response.intent || 'lainnya',
      confidence: typeof response.confidence === 'number' ? Number(response.confidence.toFixed(4)) : 0,
      route: response.route || 'fallback',
      source: response.source || 'unknown',
    };
    fs.appendFileSync(FALLBACK_LOG_PATH, `${JSON.stringify(entry)}\n`, 'utf-8');
  } catch (err) {
    console.warn('[Fallback Log Error]', err.message);
  }
}

function getLocalDateStr(offsetDays = 0) {
  const now = new Date();
  now.setDate(now.getDate() + offsetDays);
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const FAQ_INTENTS_SET = new Set(['sapaan', 'tanya_harga', 'tanya_fasilitas', 'tanya_lokasi_jam']);
const ACTION_INTENTS_SET = new Set([
  'cek_ketersediaan',
  'booking',
  'ubah_jadwal',
  'batalkan_booking',
  'status_pembayaran',
  'komplain',
]);

function extractSimpleEntities(message) {
  const entities = {};
  if (!message || typeof message !== 'string') return entities;

  const bookingMatch = message.match(/\b(LFF-\d{4}-\d{3})\b/i);
  if (bookingMatch) {
    entities.bookingCode = bookingMatch[1].toUpperCase();
  }

  const phoneMatch = message.match(/(?:\+?62|0)[\s-]?8[\d\s-]{7,13}/);
  if (phoneMatch) {
    const cleaned = phoneMatch[0].replace(/[\s-]/g, '');
    if (cleaned.length >= 9 && cleaned.length <= 15) {
      entities.phoneNumber = cleaned;
    }
  }

  if (/\b(?:gedung\s+serbaguna|serbaguna|aula(?:\s+serbaguna)?)\b/i.test(message)) {
    entities.courtHint = 'Gedung Serbaguna';
  } else {
    const courtMatch = message.match(/\b(?:lapangan|lpangan|lapangn|lpngn|lpgn|lap\.?)\s+([a-c])\b/i);
    if (courtMatch) {
      entities.courtHint = `Lapangan ${courtMatch[1].toUpperCase()}`;
    }
  }

  if (/\bsetengah\s+jam\b/i.test(message)) {
    entities.durationHint = '30 menit';
  } else if (/\bsejam\b/i.test(message)) {
    entities.durationHint = '1 jam';
  } else {
    const durHourMatch = message.match(/\b(\d{1,2})\s*jam\b/i);
    const durMinMatch = message.match(/\b(\d{1,3})\s*(?:menit|mnt)\b/i);
    if (durHourMatch) {
      entities.durationHint = `${parseInt(durHourMatch[1], 10)} jam`;
    } else if (durMinMatch) {
      entities.durationHint = `${parseInt(durMinMatch[1], 10)} menit`;
    }
  }

  const isoDateMatch = message.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoDateMatch) {
    entities.dateHint = isoDateMatch[1];
  } else if (/\b(?:minggu|mnggu|pekan)\s+depan\b/i.test(message)) {
    entities.dateHint = getLocalDateStr(7);
  } else if (/\b(?:akhir\s+pekan|weekend|wknd)\s+ini\b/i.test(message)) {
    const day = new Date().getDay();
    const diffToSat = day <= 6 && day > 0 ? 6 - day : 0;
    entities.dateHint = getLocalDateStr(diffToSat);
  } else if (/\blusa\b/i.test(message)) {
    entities.dateHint = getLocalDateStr(2);
  } else if (/\bbesok\b|\bbsk\b|\bbsok\b|\bbesk\b/i.test(message)) {
    entities.dateHint = getLocalDateStr(1);
  } else if (
    /\bhari ini\b|\bpagi ini\b|\bsiang ini\b|\bsore ini\b|\bmalam ini\b|\bmalem ini\b|\bsekarang\b|\bskrg\b|\bnanti malam\b|\bntar malem\b|\bnanti sore\b|\bnanti\b|\bntar\b/i.test(
      message
    )
  ) {
    entities.dateHint = getLocalDateStr(0);
  }

  const colonRangeMatch = message.match(
    /\b([01]?\d|2[0-3])[:.]([0-5]\d)\s*(?:-|sampai|hingga|s\/?d)\s*([01]?\d|2[0-3])[:.]([0-5]\d)\b/i
  );
  if (colonRangeMatch) {
    entities.timeHint = `${String(parseInt(colonRangeMatch[1], 10)).padStart(2, '0')}:${colonRangeMatch[2]}-${String(
      parseInt(colonRangeMatch[3], 10)
    ).padStart(2, '0')}:${colonRangeMatch[4]}`;
  } else {
    const colonTimeMatch = message.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/);
    if (colonTimeMatch) {
      const h = parseInt(colonTimeMatch[1], 10);
      const m = parseInt(colonTimeMatch[2], 10);
      entities.timeHint = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    } else {
      const wordTimeMatch = message.match(/\b(?:jam|jm|pukul|pkl)\s+(\d{1,2})(?:\s*(pagi|siang|sore|malam|mlm|malem|wib))?\b/i);
      if (wordTimeMatch) {
        let h = parseInt(wordTimeMatch[1], 10);
        const period = (wordTimeMatch[2] || '').toLowerCase();
        if (['sore', 'malam', 'mlm', 'malem'].includes(period) && h >= 1 && h <= 11) {
          h += 12;
        } else if (period === 'siang' && h >= 1 && h <= 4) {
          h += 12;
        } else if (!period && h >= 1 && h <= 5) {
          h += 12;
        }
        if (h >= 0 && h <= 23) {
          entities.timeHint = `${String(h).padStart(2, '0')}:00`;
        }
      }
    }
  }

  return entities;
}

/**
 * Fallback aturan darurat berbasis kata kunci yang selaras taksonomi 11 intent
 * (dipakai saat FastAPI tidak tersedia, bukan model ML kedua).
 */
function classifyIntent11Fallback(text) {
  const cleanText = String(text || '').trim();
  const q = cleanText.toLowerCase();
  const entities = extractSimpleEntities(cleanText);

  const buildResult = (intent, confidence, matchedKeywords = []) => {
    const route =
      intent === 'lainnya'
        ? 'fallback'
        : ACTION_INTENTS_SET.has(intent)
        ? 'action'
        : FAQ_INTENTS_SET.has(intent)
        ? 'faq'
        : 'fallback';
    return {
      text: cleanText,
      message: cleanText,
      intent,
      confidence,
      candidates: [{ intent, confidence }],
      route,
      entities,
      lowConfidence: true,
      modelType: 'Keyword Fallback (API tidak tersedia)',
      matchedKeywords,
      suggestedAction: getSuggestedActionForIntent(intent),
    };
  };

  if (isExplicitlyOutOfContext(cleanText)) {
    return buildResult('lainnya', 0.30, []);
  }

  const rules = [
    {
      intent: 'komplain',
      keywords: [
        'komplain', 'keluhan', 'kecewa', 'rusak', 'kotor', 'licin', 'mati sebelah',
        'bau', 'bolong', 'sobek', 'kempes', 'bocor', 'double charge', 'kurang ramah',
        'barang saya hilang', 'terkelupas', 'jorok',
      ],
    },
    {
      intent: 'batalkan_booking',
      keywords: [
        'batal', 'batalin', 'batalkan', 'cancel', 'dicancel', 'refund',
        'tidak jadi main', 'nggak jadi', 'gak jadi', 'hapus pesanan',
      ],
    },
    {
      intent: 'ubah_jadwal',
      keywords: [
        'reschedule', 'resedul', 'ubah jadwal', 'ganti jadwal', 'ganti jam',
        'ganti hari', 'pindah jam', 'pindah tanggal', 'geser', 'undur',
        'mundur', 'majuin', 'revisi waktu', 'ubah durasi',
      ],
    },
    {
      intent: 'status_pembayaran',
      keywords: [
        'status pembayaran', 'status booking', 'status pesanan', 'status qris',
        'sudah bayar', 'sudah transfer', 'sudah scan', 'cek pembayaran',
        'cek status', 'lunas', 'bukti bayar', 'verifikasi pembayaran',
        'lacak booking', 'cek booking', 'cek pesanan', 'cekin booking',
      ],
    },
    {
      intent: 'cek_ketersediaan',
      keywords: [
        'kosong', 'tersedia', 'available', 'sisa slot', 'cek slot', 'cek jadwal',
        'jadwal kosong', 'penuh', 'ramai', 'rame', 'sepi', 'padat',
        'masih ada', 'bisa dipake', 'masih bisa main',
      ],
    },
    {
      intent: 'booking',
      keywords: [
        'booking', 'boking', 'bookingin', 'bookingkan', 'pesan lapangan',
        'mau pesan', 'ingin pesan', 'mau sewa', 'ingin sewa', 'reservasi',
        'keep slot', 'order lapangan', 'daftarin', 'cara pesan', 'cara booking',
        'alur reservasi', 'bikin pesanan',
      ],
    },
    {
      intent: 'tanya_lokasi_jam',
      keywords: [
        'alamat', 'lokasi', 'dimana', 'di mana', 'patokan', 'rute', 'google maps',
        'shareloc', 'jam buka', 'jam tutup', 'sampai jam berapa', 'buka sampai',
        'buka jam berapa', 'jam operasional', 'tutupnya jam', 'buka setiap hari',
        'hari libur', 'tanggal merah',
      ],
    },
    {
      intent: 'tanya_harga',
      keywords: [
        'harga', 'tarif', 'biaya', 'ongkos', 'pricelist', 'rate', 'berapa',
        'diskon', 'qris', 'bayar pakai', 'metode bayar', 'metode pembayaran',
        'transfer bank', 'virtual account', 'gopay', 'ovo', 'dana', 'shopeepay',
        'tunai', 'cash', 'dp dulu',
      ],
    },
    {
      intent: 'tanya_fasilitas',
      keywords: [
        'fasilitas', 'shower', 'kamar mandi', 'toilet', 'musholla', 'mushola',
        'parkir', 'kantin', 'rumput', 'sintetis', 'tribun', 'lampu', 'sound system',
        'wifi', 'loker', 'bola', 'rompi', 'sepatu', 'aturan', 'tata tertib', 'merokok',
      ],
    },
    {
      intent: 'sapaan',
      keywords: [
        'halo', 'hai', 'selamat pagi', 'selamat siang', 'selamat sore',
        'selamat malam', 'permisi', 'assalamualaikum', 'punten', 'pagi min',
        'malam kak', 'salam kenal',
      ],
    },
  ];

  for (const rule of rules) {
    const hits = rule.keywords.filter((kw) => q.includes(kw));
    if (hits.length > 0) {
      return buildResult(rule.intent, 0.55, hits);
    }
  }

  // Jika ada kode booking/no HP tapi tidak cocok kata kunci reschedule/cancel/booking -> cek status
  if (entities.bookingCode || entities.phoneNumber) {
    return buildResult('status_pembayaran', 0.50, ['entity_ref']);
  }

  // Fallback sapaan singkat "hi"/"p"/"tes"
  if (/^(hi|hello|p|tes|test)\b/i.test(q)) {
    return buildResult('sapaan', 0.50, [q.split(/\s+/)[0]]);
  }

  return buildResult('lainnya', 0.25, []);
}

const INTENT_DISPLAY_LABELS = {
  sapaan: 'Sapaan / Salam',
  tanya_harga: 'Tarif Sewa & Metode Pembayaran',
  tanya_fasilitas: 'Fasilitas & Aturan Sewa',
  tanya_lokasi_jam: 'Alamat Lokasi & Jam Operasional',
  cek_ketersediaan: 'Cek Ketersediaan Jadwal & Keramaian',
  booking: 'Pemesanan / Booking Lapangan',
  ubah_jadwal: 'Perubahan Jadwal (Reschedule)',
  batalkan_booking: 'Pembatalan Booking',
  status_pembayaran: 'Cek Status Pembayaran / Booking',
  komplain: 'Keluhan & Masukan Layanan',
  lainnya: 'Topik di Luar Layanan Lasdo',
};


const WA_NUMBER = '6281234567890';
function waLink(text) {
  return `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(text)}`;
}

function stripMarkdown(text) {
  return String(text || '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/(^|\s)\*([^\*\n]+)\*/g, '$1$2')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/`+/g, '')
    .trim();
}

const SYSTEM_PROMPT = `Anda adalah asisten virtual cerdas resmi untuk "${BUSINESS_INFO.name}", dikelola oleh ${BUSINESS_INFO.owner} (${BUSINESS_INFO.team}).
Fakta Resmi Usaha:
- Layanan: Lapangan futsal indoor rumput sintetis dan Gedung Serbaguna untuk berbagai acara.
- Alamat: ${BUSINESS_INFO.address}.
- Kontak Pengelola / WhatsApp: ${BUSINESS_INFO.phone}.
- Jam Operasional: ${BUSINESS_INFO.operationalText}.
- Tarif Sewa Dasar:
  * Futsal Siang (06:00 - 17:00, Senin-Jumat): Rp 100.000 / jam.
  * Futsal Malam (17:00 - 24:00) & Akhir Pekan/Libur Nasional: Rp 150.000 / jam.
  * Gedung Serbaguna: Rp 300.000 / jam (termasuk panggung & sound system).
- Pembayaran: QRIS resmi ${BUSINESS_INFO.name} (m-banking & e-wallet) dan Transfer Bank / Virtual Account.
- Fasilitas: Rumput sintetis standar indoor, pencahayaan LED, tribun penonton, ruang ganti & shower air bersih, toilet, musholla, kantin, sound system gedung serbaguna, dan area parkir luas.
- Aturan Sewa: Wajib sepatu futsal (dilarang sepatu bola pul besi), hadir 10 menit sebelum jam main, dilarang merokok di area lapangan, reschedule/pembatalan maksimal H-1.

BATASAN KETAT:
1. HANYA jawab pertanyaan seputar ${BUSINESS_INFO.name} (tarif, fasilitas, aturan, alamat, jam operasional, pembayaran, dan arahan ke form pemesanan).
2. Jika pengguna bertanya topik di luar konteks usaha (cuaca, politik, resep, coding, matematika, harga saham, curhat, dll.), TOLAK dengan sopan dan arahkan kembali ke layanan ${BUSINESS_INFO.name}.
3. Jawab ringkas, ramah, akurat, dan sertakan arahan mengecek jadwal atau memesan di form website.
4. Gunakan teks polos saja: DILARANG memakai format markdown seperti **tebal**, # judul, backtick, atau simbol bullet; widget chat menampilkan teks apa adanya.

Contoh Few-Shot:
User: "Apakah boleh pakai sepatu bola pul besi di lapangan?"
Asisten: "Mohon maaf, demi menjaga kualitas rumput sintetis indoor Lasdo Family Futsal, pemain wajib memakai sepatu futsal (bukan sepatu bola pul besi). Jika ingin memesan jadwal, silakan pilih slot kosong pada menu Ketersediaan Jadwal & Pemesanan di website."

User: "Cuaca hari ini hujan tidak?"
Asisten: "Mohon maaf, saya adalah asisten virtual resmi Lasdo Family Futsal dan hanya dapat membantu informasi seputar penyewaan lapangan futsal, gedung serbaguna, tarif, jadwal kosong, dan pembayaran. Ada yang ingin ditanyakan terkait penyewaan?"`;

function getSuggestedActionForIntent(intent) {
  switch (intent) {
    case 'tanya_fasilitas':
      return 'Lihat Fasilitas';
    case 'status_pembayaran':
    case 'ubah_jadwal':
    case 'batalkan_booking':
    case 'komplain':
      return 'Cek Status QRIS';
    default:
      return 'Buka Jadwal & Pemesanan';
  }
}

// Jawaban Fallback Template Aman saat REST API Intent tidak terjangkau / timeout
async function getFallbackChatbotReply(question) {
  const q = question.toLowerCase();

  // Pertanyaan di luar konteks
  const outOfContextKeywords = [
    'siapa presiden', 'presiden', 'resep', 'koding', 'coding', 'javascript', 'python',
    'matematika', 'fisika', 'politik', 'pemilu', 'cuaca', 'ibu kota',
    'terjemahkan', 'translate', 'novel', 'cerita lucu', 'film', 'saham', 'bitcoin',
    'curhat', 'puisi', 'dongeng', 'lagu', 'artis'
  ];

  if (outOfContextKeywords.some((kw) => q.includes(kw))) {
    return {
      reply: `Mohon maaf, saya adalah asisten virtual resmi ${BUSINESS_INFO.name}. Saya hanya dapat membantu informasi seputar penyewaan lapangan futsal, gedung serbaguna, jadwal kosong, tarif sewa, fasilitas, dan status pembayaran QRIS kami. Hubungi pengelola di ${BUSINESS_INFO.phone} bila membutuhkan bantuan lebih lanjut.`,
      source: 'fallback_guardrail',
      suggestedAction: 'Buka Jadwal & Pemesanan',
    };
  }

  // Tanya Alamat / Lokasi / Jam Buka
  if (
    q.includes('alamat') ||
    q.includes('lokasi') ||
    q.includes('dimana') ||
    q.includes('di mana') ||
    q.includes('jam') ||
    q.includes('buka') ||
    q.includes('tutup') ||
    q.includes('operasional') ||
    q.includes('kapan')
  ) {
    return {
      reply: `${BUSINESS_INFO.name} berlokasi di ${BUSINESS_INFO.address}.\nJam operasional kami buka setiap hari (Senin–Minggu, termasuk hari libur) pukul ${BUSINESS_INFO.operationalText}.\nUntuk melihat slot jam kosong secara real-time, silakan buka bagian "Ketersediaan Jadwal" di website ini.`,
      source: 'fallback_template',
      suggestedAction: 'Buka Jadwal & Pemesanan',
    };
  }

  // Tanya Tarif / Harga
  if (q.includes('tarif') || q.includes('harga') || q.includes('biaya') || q.includes('berapa')) {
    const pricing = await getPricing();
    const fmt = (n) => Number(n).toLocaleString('id-ID');
    return {
      reply: `Tarif sewa resmi di ${BUSINESS_INFO.name}:\n• Futsal Siang (06:00 - 17:00, Senin-Jumat): Rp ${fmt(pricing.futsal_day)} / jam\n• Futsal Malam (17:00 - 24:00) & Akhir Pekan/Libur Nasional: Rp ${fmt(pricing.futsal_night_weekend)} / jam\n• Gedung Serbaguna (Acara/Event): Rp ${fmt(pricing.serbaguna)} / jam (sudah termasuk panggung & sound system).\n\nTarif otomatis terkunci saat Anda membuat pesanan dan tidak akan berubah.`,
      source: 'fallback_template',
      suggestedAction: 'Buka Jadwal & Pemesanan',
    };
  }

  // Tanya QRIS / Pembayaran
  if (q.includes('qris') || q.includes('bayar') || q.includes('transfer') || q.includes('rekening') || q.includes('metode')) {
    return {
      reply: `Pembayaran dapat dilakukan menggunakan QRIS resmi "${BUSINESS_INFO.name}" (mendukung semua m-banking & e-wallet seperti GoPay, OVO, Dana, ShopeePay) maupun Transfer Bank / Virtual Account. Setelah melakukan pembayaran, Anda dapat melacak status pesanan pada menu "Cek Status QRIS".`,
      source: 'fallback_template',
      suggestedAction: 'Cek Status QRIS',
    };
  }

  // Tanya Fasilitas
  if (q.includes('fasilitas') || q.includes('toilet') || q.includes('shower') || q.includes('musholla') || q.includes('parkir') || q.includes('kantin') || q.includes('aturan')) {
    return {
      reply: `Fasilitas lengkap di ${BUSINESS_INFO.name}:\n1. Lapangan indoor rumput sintetis berstandar dengan jaring pengaman dan pencahayaan LED terang.\n2. Tribun penonton yang nyaman.\n3. Ruang ganti dan kamar mandi shower air bersih.\n4. Musholla yang bersih dan tenang.\n5. Kantin penyedia minuman dan makanan ringan.\n6. Area parkir luas dan aman untuk motor & mobil.\nAturan sewa: wajib sepatu futsal non-pul besi, hadir 10 menit sebelum main, dan dilarang merokok di area lapangan.`,
      source: 'fallback_template',
      suggestedAction: 'Lihat Fasilitas',
    };
  }

  // Tanya Gedung Serbaguna / Acara
  if (q.includes('serbaguna') || q.includes('acara') || q.includes('event') || q.includes('pernikahan') || q.includes('syukuran') || q.includes('gathering') || q.includes('senam')) {
    return {
      reply: `Lapangan ${BUSINESS_INFO.name} dapat dialihfungsikan menjadi Gedung Serbaguna berkapasitas luas untuk acara resepsi, syukuran, senam komunitas, atau gathering perusahaan dengan tarif Rp 300.000/jam. Silakan pilih opsi "Gedung Serbaguna" pada formulir pemesanan.`,
      source: 'fallback_template',
      suggestedAction: 'Buka Jadwal & Pemesanan',
    };
  }

  // Tanya Cara Booking / Jadwal
  if (q.includes('cara') || q.includes('booking') || q.includes('pesan') || q.includes('sewa') || q.includes('daftar') || q.includes('jadwal') || q.includes('kosong')) {
    return {
      reply: 'Cara pemesanan sangat mudah:\n1. Pilih tanggal sewa di grid "Ketersediaan Jadwal".\n2. Klik jam mulai yang berstatus "Tersedia".\n3. Isi data nama, nomor HP WhatsApp, email, metode pembayaran, dan durasi sewa.\n4. Klik "Buat Pesanan". Sistem akan mengunci harga dan memberikan kode booking serta detail pembayaran.',
      source: 'fallback_template',
      suggestedAction: 'Buka Jadwal & Pemesanan',
    };
  }

  // Sapaan umum
  if (/^(halo|hai|hi|hello|selamat\s+(pagi|siang|sore|malam)|permisi|assalamualaikum|punten)\b/i.test(q.trim())) {
    return {
      reply: `Halo! Saya asisten virtual ${BUSINESS_INFO.name}. Anda dapat menanyakan tarif sewa lapangan/gedung serbaguna, alamat & jam operasional (${BUSINESS_INFO.operationalText}), fasilitas, pembayaran QRIS/transfer, atau cek jadwal kosong.`,
      source: 'fallback_template',
      suggestedAction: 'Buka Jadwal & Pemesanan',
    };
  }

  // Default fallback guardrail aman
  return {
    reply: `Mohon maaf, saya belum memahami pertanyaan tersebut atau berada di luar informasi layanan ${BUSINESS_INFO.name}. Saya dapat membantu info tarif sewa, jadwal kosong, alamat (${BUSINESS_INFO.address}), fasilitas, serta status pembayaran QRIS. Hubungi pengelola di ${BUSINESS_INFO.phone} jika butuh bantuan admin.`,
    source: 'fallback_guardrail',
    suggestedAction: 'Buka Jadwal & Pemesanan',
  };
}

function normalizeMlApiBase(rawUrl) {
  let base = (rawUrl || '').trim().replace(/\/+$/, '');
  if (!base) return '';
  if (!/^https?:\/\//i.test(base)) {
    base = `https://${base}`;
  }
  return base;
}

function resolveMlServiceUrl(endpointPath) {
  const suffix = endpointPath.startsWith('/') ? endpointPath : `/${endpointPath}`;
  const explicitIntentUrl = normalizeMlApiBase(process.env.INTENT_MODEL_API_URL);
  if (explicitIntentUrl) {
    const base = explicitIntentUrl.replace(/\/(classify-intent|retrieve-faq|classify-sentiment)$/i, '');
    return `${base}${suffix}`;
  }

  const crowdBase = (process.env.CROWD_MODEL_API_URL || '')
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/(predict|crowd-prediction)$/i, '');

  return crowdBase ? `${crowdBase}${suffix}` : '';
}

function resolveIntentApiUrl() {
  return resolveMlServiceUrl('/classify-intent');
}

async function retrieveFaqPassages(userQuestion) {
  const ragUrl = resolveMlServiceUrl('/retrieve-faq');
  if (!ragUrl) {
    return { ok: false, reason: 'ML_API_URL_NOT_SET' };
  }
  try {
    const res = await fetch(ragUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: userQuestion }),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) {
      return { ok: false, reason: `HTTP_${res.status}` };
    }
    const data = await res.json();
    return {
      ok: true,
      grounded: Boolean(data?.grounded),
      bestScore: Number(data?.bestScore || 0),
      threshold: Number(data?.threshold || 0.185),
      topPassages: Array.isArray(data?.topPassages) ? data.topPassages : [],
    };
  } catch (err) {
    return { ok: false, reason: err.message || 'RAG_UNAVAILABLE' };
  }
}

function buildGroundedRagTemplateReply(intent, topPassages) {
  if (!Array.isArray(topPassages) || topPassages.length === 0) return null;
  const primary = topPassages[0];
  const secondary = topPassages.length > 1 && topPassages[1].score >= primary.score * 0.65 ? topPassages[1] : null;
  const parts = [`${primary.content}`];
  if (secondary && secondary.id !== primary.id) {
    parts.push(`${secondary.content}`);
  }
  if (primary.perlu_konfirmasi_umkm || secondary?.perlu_konfirmasi_umkm) {
    parts.push(`Catatan konfirmasi UMKM: silakan konfirmasi detail lanjutan kepada pengelola di ${BUSINESS_INFO.phone}.`);
  }
  return {
    reply: parts.join('\n\n'),
    source: 'rag_template',
    suggestedAction: getSuggestedActionForIntent(intent),
  };
}

async function classifySentimentUrgency(userMessage) {
  const sentUrl = resolveMlServiceUrl('/classify-sentiment');
  if (!sentUrl) {
    return null;
  }
  try {
    const res = await fetch(sentUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: userMessage }),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !data.urgency) return null;
    return {
      urgency: data.urgency,
      confidence: Number(data.confidence || 0),
      candidates: Array.isArray(data.candidates) ? data.candidates : [],
      modelType: data.modelType || 'Sentiment Classifier',
    };
  } catch (_err) {
    return null;
  }
}

async function buildFaqTemplateReply(intent) {
  if (intent === 'sapaan') {
    return {
      reply: `Halo! Selamat datang di ${BUSINESS_INFO.name}. Saya siap membantu informasi tarif sewa, jadwal slot kosong, fasilitas & aturan sewa, alamat & jam operasional, serta pelacakan status pembayaran QRIS. Ada yang bisa dibantu?`,
      source: 'faq_template',
      suggestedAction: 'Buka Jadwal & Pemesanan',
    };
  }

  if (intent === 'tanya_harga') {
    const pricing = await getPricing();
    const fmt = (n) => Number(n).toLocaleString('id-ID');
    return {
      reply: `Tarif sewa resmi di ${BUSINESS_INFO.name}:\n• Futsal Siang (06:00 - 17:00, Senin-Jumat): Rp ${fmt(pricing.futsal_day)} / jam\n• Futsal Malam (17:00 - 24:00) & Akhir Pekan/Libur Nasional: Rp ${fmt(pricing.futsal_night_weekend)} / jam\n• Gedung Serbaguna (Acara/Event): Rp ${fmt(pricing.serbaguna)} / jam (termasuk panggung & sound system).\n\nMetode Pembayaran: menerima QRIS resmi ${BUSINESS_INFO.name} (m-banking & e-wallet) serta Transfer Bank / Virtual Account. Harga terkunci otomatis saat pesanan dibuat.`,
      source: 'faq_template',
      suggestedAction: 'Buka Jadwal & Pemesanan',
    };
  }

  if (intent === 'tanya_fasilitas') {
    return {
      reply: `Fasilitas lengkap di ${BUSINESS_INFO.name}:\n1. Lapangan indoor rumput sintetis berstandar dengan jaring pengaman & pencahayaan LED.\n2. Tribun penonton yang nyaman.\n3. Ruang ganti & kamar mandi shower air bersih.\n4. Musholla yang bersih dan tenang.\n5. Kantin penyedia minuman & makanan ringan.\n6. Area parkir luas untuk motor & mobil (serta sound system untuk Gedung Serbaguna).\n\nAturan sewa: wajib menggunakan sepatu futsal (bukan pul besi), hadir 10 menit sebelum main, dan dilarang merokok di area lapangan.`,
      source: 'faq_template',
      suggestedAction: 'Lihat Fasilitas',
    };
  }

  if (intent === 'tanya_lokasi_jam') {
    return {
      reply: `${BUSINESS_INFO.name} beralamat di ${BUSINESS_INFO.address}.\nJam operasional buka setiap hari (Senin–Minggu, termasuk hari libur nasional) pukul ${BUSINESS_INFO.operationalText}.\nSilakan buka bagian "Ketersediaan Jadwal" untuk melihat slot yang tersedia atau hubungi pengelola di ${BUSINESS_INFO.phone}.`,
      source: 'faq_template',
      suggestedAction: 'Buka Jadwal & Pemesanan',
    };
  }

  return null;
}

async function buildActionReply(classification) {
  const { intent, entities = {} } = classification;

  if (intent === 'cek_ketersediaan') {
    const targetDate = entities.dateHint || getLocalDateStr();
    const schedule = await getDailySchedule(targetDate);
    const availableSlots = schedule.slots.filter((s) => s.isAvailable);

    if (entities.timeHint) {
      const targetHour = parseInt(entities.timeHint.split(':')[0], 10);
      const matchedSlot = schedule.slots.find((s) => s.hour === targetHour);

      if (!matchedSlot) {
        return {
          reply: `Jam ${entities.timeHint} berada di luar jam operasional kami (${BUSINESS_INFO.operationalText}). Silakan pilih jam antara 06:00 hingga 23:00 WIB pada grid "Ketersediaan Jadwal".`,
          source: 'action_schedule_lookup',
          suggestedAction: 'Buka Jadwal & Pemesanan',
        };
      }

      const alternativeHours = availableSlots
        .slice(0, 6)
        .map((s) => `${String(s.hour).padStart(2, '0')}:00`)
        .join(', ');

      if (matchedSlot.isAvailable) {
        return {
          reply: `Untuk tanggal ${targetDate}, slot jam ${matchedSlot.timeLabel} berstatus **Tersedia** (tarif estimasi Futsal Rp ${Number(matchedSlot.futsalPrice).toLocaleString('id-ID')}/jam).\nTotal masih ada ${availableSlots.length} dari ${schedule.totalSlots} slot kosong hari itu${alternativeHours ? ` (${alternativeHours})` : ''}. Silakan klik slot di grid jadwal untuk melanjutkan pemesanan.`,
          source: 'action_schedule_lookup',
          suggestedAction: 'Buka Jadwal & Pemesanan',
        };
      }

      return {
        reply: `Maaf, untuk tanggal ${targetDate} slot jam ${matchedSlot.timeLabel} sudah terisi (${matchedSlot.booking?.booking_status || 'Terpesan'}).\n${
          availableSlots.length > 0
            ? `Slot lain yang masih tersedia pada ${targetDate}: ${alternativeHours}${availableSlots.length > 6 ? ` (+${availableSlots.length - 6} slot lainnya)` : ''}.`
            : 'Seluruh slot pada tanggal tersebut sudah penuh. Silakan pilih tanggal lain di grid jadwal.'
        }`,
        source: 'action_schedule_lookup',
        suggestedAction: 'Buka Jadwal & Pemesanan',
      };
    }

    const previewHours = availableSlots
      .slice(0, 8)
      .map((s) => `${String(s.hour).padStart(2, '0')}:00`)
      .join(', ');
    const moreNote = availableSlots.length > 8 ? ` (+${availableSlots.length - 8} slot lainnya)` : '';

    return {
      reply:
        availableSlots.length > 0
          ? `Untuk tanggal ${targetDate}, tersedia ${availableSlots.length} dari ${schedule.totalSlots} slot jam kosong:\n${previewHours}${moreNote}.\n\nAnda juga dapat melihat kepadatan dan memilih slot langsung pada grid "Ketersediaan Jadwal" di website ini.`
          : `Maaf, seluruh slot untuk tanggal ${targetDate} sudah terisi penuh. Silakan cek tanggal lain pada grid "Ketersediaan Jadwal".`,
      source: 'action_schedule_lookup',
      suggestedAction: 'Buka Jadwal & Pemesanan',
    };
  }

  if (intent === 'booking') {
    const hints = [];
    if (entities.courtHint) hints.push(entities.courtHint);
    if (entities.dateHint) hints.push(`tanggal **${entities.dateHint}**`);
    if (entities.timeHint) hints.push(`pukul **${entities.timeHint} WIB**`);
    if (entities.durationHint) hints.push(`durasi **${entities.durationHint}**`);
    const hintText =
      hints.length > 0
        ? `Kami mendeteksi rencana jadwal Anda untuk ${hints.join(', ')}. `
        : '';

    return {
      reply: `${hintText}Pemesanan dilakukan langsung melalui formulir web agar jadwal otomatis terkunci dan bebas bentrok:\n1. Buka bagian "Ketersediaan Jadwal" & pilih tanggal yang diinginkan.\n2. Klik slot jam mulai yang berstatus "Tersedia".\n3. Lengkapi nama, nomor WhatsApp, email, jenis layanan (Futsal / Gedung Serbaguna), durasi, dan metode bayar (QRIS / Transfer Bank).\n4. Klik "Buat Pesanan" untuk mendapatkan kode booking.`,
      source: 'action_booking_redirect',
      suggestedAction: 'Buka Jadwal & Pemesanan',
    };
  }

  if (intent === 'status_pembayaran') {
    const query = entities.bookingCode || entities.phoneNumber;
    if (query) {
      const booking = await lookupBooking(query);
      if (booking) {
        return {
          reply: `Status Pesanan (${booking.booking_code}):\n• Nama: ${booking.customer_name}\n• Jadwal: ${booking.date} (${String(booking.start_hour).padStart(2, '0')}:00 - ${String(booking.end_hour).padStart(2, '0')}:00)\n• Status Pemesanan: ${booking.booking_status}\n• Metode / Status Pembayaran: ${booking.payment_method || 'QRIS'} — ${booking.payment_status}\n• Total: Rp ${Number(booking.total_price).toLocaleString('id-ID')}`,
          source: 'action_payment_lookup',
          suggestedAction: 'Cek Status QRIS',
        };
      }
      return {
        reply: `Pesanan dengan referensi "${query}" tidak ditemukan. Pastikan kode booking (contoh: LFF-2611-001) atau nomor WhatsApp sudah benar pada menu "Cek Status QRIS".`,
        source: 'action_payment_lookup',
        suggestedAction: 'Cek Status QRIS',
      };
    }

    return {
      reply: 'Untuk mengecek status booking atau pembayaran QRIS/Transfer, silakan sertakan kode booking Anda (contoh: LFF-2611-001) atau nomor WhatsApp terdaftar, atau gunakan langsung bagian "Cek Status QRIS" di halaman ini.',
      source: 'action_payment_lookup',
      suggestedAction: 'Cek Status QRIS',
    };
  }

  if (intent === 'ubah_jadwal' || intent === 'batalkan_booking') {
    const isReschedule = intent === 'ubah_jadwal';
    const codeNote = entities.bookingCode ? ` untuk kode **${entities.bookingCode}**` : '';
    return {
      reply: `Permintaan ${isReschedule ? 'perubahan jadwal (reschedule)' : 'pembatalan booking'}${codeNote} dapat diproses maksimal **H-1** sebelum jam main.\nSilakan cek detail pesanan Anda di menu "Cek Status QRIS" lalu hubungi pengelola melalui WhatsApp (${BUSINESS_INFO.phone}) dengan menyertakan kode booking agar segera ditindaklanjuti.`,
      source: 'action_booking_policy_redirect',
      suggestedAction: 'Cek Status QRIS',
    };
  }

  if (intent === 'komplain') {
    const urgency = classification.urgency || classification.sentiment?.urgency;
    if (urgency === 'tinggi') {
      return {
        reply: `Mohon maaf sebesar-besarnya atas kendala serius yang Anda alami di ${BUSINESS_INFO.name}. Keluhan Anda kami tangani sebagai prioritas. Silakan segera hubungi admin/pengelola melalui tombol WhatsApp di bawah ini (atau telepon ${BUSINESS_INFO.phone}), sertakan kode booking bila ada, agar dapat segera kami tindaklanjuti.`,
        source: 'action_complaint_handoff',
        suggestedAction: 'Hubungi Pengelola via WhatsApp',
        actionUrl: waLink('Halo Lasdo Family Futsal, saya mengalami kendala serius dan membutuhkan bantuan segera. Kode booking saya: '),
      };
    }
    return {
      reply: `Mohon maaf atas ketidaknyamanan yang Anda alami di ${BUSINESS_INFO.name}. Masukan Anda sangat penting bagi kami. Silakan sampaikan detail kendala (beserta kode booking bila ada) langsung kepada pengelola melalui tombol WhatsApp di bawah ini (atau hubungi ${BUSINESS_INFO.phone}) agar admin kami dapat segera menindaklanjuti.`,
      source: 'action_complaint_handoff',
      suggestedAction: 'Hubungi Pengelola via WhatsApp',
      actionUrl: waLink('Halo Lasdo Family Futsal, saya ingin menyampaikan keluhan/kendala. Kode booking saya: '),
    };
  }

  return null;
}

function buildClarificationReply(classification) {
  const candidates = Array.isArray(classification.candidates) ? classification.candidates.slice(0, 3) : [];
  const optionsText = candidates
    .map((c, idx) => `${idx + 1}. ${INTENT_DISPLAY_LABELS[c.intent] || c.intent}`)
    .join('\n');

  return {
    reply: `Supaya saya tidak salah menjawab, maksud pertanyaan Anda lebih mendekati topik yang mana?\n${optionsText}\n\nSilakan ketik ulang topik yang Anda maksud atau langsung cek jadwal & status QRIS lewat tombol di bawah.`,
    source: 'intent_clarification',
    suggestedAction: 'Buka Jadwal & Pemesanan',
  };
}

function buildFallbackGuardrailReply() {
  return {
    reply: `Mohon maaf, saya adalah asisten virtual resmi ${BUSINESS_INFO.name} dan hanya dapat membantu informasi seputar penyewaan lapangan futsal, gedung serbaguna, tarif sewa, jadwal kosong, fasilitas, serta status pembayaran QRIS. Untuk bantuan langsung, silakan hubungi pengelola di ${BUSINESS_INFO.phone}.`,
    source: 'intent_guardrail',
    suggestedAction: 'Buka Jadwal & Pemesanan',
  };
}

async function generateGeminiFaqReply(userQuestion, classification, ragPassages = []) {
  const apiKey = (process.env.AI_API_KEY || '').trim();
  if (!apiKey) {
    return { ok: false, reason: 'AI_API_KEY_NOT_SET' };
  }

  try {
    const modelName = process.env.AI_MODEL_NAME || 'gemini-3.5-flash-lite';
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`;

    const ragContext =
      Array.isArray(ragPassages) && ragPassages.length > 0
        ? `\n\nPASASE KONTEKS RESMI (JAWAB HANYA DARI PASASE INI):\n${ragPassages
            .map((p, idx) => `[${idx + 1}] (${p.id} | ${p.title}): ${p.content}`)
            .join('\n')}`
        : '';

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `${SYSTEM_PROMPT}${ragContext}\n\nKonteks Klasifikasi: intent=${classification.intent}, confidence=${classification.confidence}\nPertanyaan Customer: "${userQuestion}"`,
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 350,
        },
      }),
      signal: AbortSignal.timeout(GEMINI_API_TIMEOUT_MS),
    });

    if (!res.ok) {
      return { ok: false, reason: `HTTP_${res.status}` };
    }

    const data = await res.json();
    const replyText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!replyText || !replyText.trim()) {
      return { ok: false, reason: 'EMPTY_GEMINI_RESPONSE' };
    }

    return { ok: true, text: stripMarkdown(replyText) };
  } catch (err) {
    return { ok: false, reason: err.message || 'GEMINI_ERROR' };
  }
}

/**
 * Handle Pertanyaan Chatbot Customer:
 * 1. Panggil FastAPI Intent REST API (INTENT_MODEL_API_URL) dengan timeout 5 detik.
 * 2. Routing berdasarkan field `route`: faq / action / clarification / fallback.
 * 3. Bila API intent tidak terjangkau / timeout: gunakan fallback template aman (bukan model JS kedua) + log.
 */
const STRICT_COMPOUND_OOD_PHRASES = [
  'lapangan kerja', 'lapangan pekerjaan', 'lowongan kerja', 'teknik sipil',
  'jadwal bola', 'siaran langsung', 'liga inggris', 'liga champions', 'timnas indonesia', 'timnas u23',
  'tiket kereta', 'tiket pesawat', 'tiket bus', 'kereta api', 'penerbangan', 'garuda', 'lion air',
  'jadwal dokter', 'jadwal praktek', 'jadwal rilis', 'jadwal wawancara', 'jadwal ujian',
  'membatalkan pesanan makanan', 'membatalkan langganan', 'grabfood', 'gofood', 'tokopedia',
  'shopee paylater', 'komplain paket', 'paket jne', 'ongkos kirim', 'servis ac mobil',
];

const DOMAIN_ANCHOR_KEYWORDS = [
  'futsal', 'lapangan', 'gedung serbaguna', 'lasdo', 'booking', 'boking',
  'reservasi', 'sewa', 'slot', 'qris', 'reschedule', 'turnamen', 'sparing',
  'shower', 'musholla', 'mushola', 'kantin', 'parkir', 'rompi', 'wasit',
  'rumput', 'sintetis', 'tribun', 'gawang', 'toilet', 'kamar mandi',
];

const STRICT_OOD_KEYWORDS = [
  // Politik, edukasi, hiburan, umum
  'siapa presiden', 'presiden', 'resep', 'koding', 'coding', 'javascript', 'python',
  'matematika', 'fisika', 'rumus', 'luas permukaan', 'sejarah', 'majapahit',
  'hasil dari', 'dikali', 'dibagi', 'ditambah', 'dikurangi',
  'perkalian', 'pembagian', 'politik', 'pemilu', 'ibu kota', 'rektor', 'universitas',
  'terjemahkan', 'translate', 'novel', 'cerita lucu', 'film', 'netflix', 'anime', 'one piece',
  'curhat', 'sedih', 'puisi', 'dongeng', 'lagu', 'artis', 'piala dunia',
  // Crypto & investasi
  'saham', 'ihsg', 'bbca', 'crypto', 'kripto', 'bitcoin', 'btc', 'ethereum', 'solana',
  'reksadana', 'harga emas', 'emas antam', 'forex', 'trading',
  // Elektronik & perbaikan rumah tangga
  'kulkas', 'mesin cuci', 'televisi', 'tv lcd', 'tv led', 'iphone', 'xiaomi', 'samsung',
  'laptop', 'windows 11', 'printer', 'dispenser', 'charger', 'kompor', 'pompa air',
  'memperbaiki', 'membetulkan', 'whatsapp yang tidak bisa',
  // Cuaca, kuliner, otomotif, kesehatan, logistik & belanja non-Lasdo
  'cuaca', 'prakiraan cuaca', 'bmkg', 'hujan deras', 'suhu udara', 'derajat celcius',
  'soto ayam', 'rendang', 'seblak', 'rumah makan', 'restoran',
  'servis motor', 'servis mobil', 'bengkel', 'oli gardan', 'honda vario', 'motor beat', 'kredit motor', 'stnk',
  'dokter', 'puskesmas', 'rumah sakit', 'apotek', 'obat', 'batuk', 'demam', 'sakit gigi', 'bpjs',
  'tagihan listrik', 'pln', 'pajak kendaraan', 'hotel', 'kolam renang', 'wisata pantai',
  'jalan tol', 'pasar tanah abang', 'toko bunga', 'gramedia', 'beras medium', 'spotify',
  'wawancara kerja', 'batas transfer harian',
];

function isExplicitlyOutOfContext(question) {
  const q = question.toLowerCase();
  if (STRICT_COMPOUND_OOD_PHRASES.some((ph) => q.includes(ph))) {
    return true;
  }
  if (DOMAIN_ANCHOR_KEYWORDS.some((kw) => q.includes(kw))) {
    return false;
  }
  return STRICT_OOD_KEYWORDS.some((kw) => q.includes(kw));
}

async function processChatbotMessageInner(message) {
  if (!message || typeof message !== 'string' || message.trim().length === 0) {
    const err = new Error('Pesan pertanyaan tidak boleh kosong.');
    err.statusCode = 400;
    throw err;
  }

  const userQuestion = message.trim();
  if (userQuestion.length > MAX_MESSAGE_LENGTH) {
    const err = new Error(`Panjang pesan maksimal ${MAX_MESSAGE_LENGTH} karakter.`);
    err.statusCode = 400;
    throw err;
  }

  const result = await _processChatbotCore(userQuestion);
  appendFallbackLog(userQuestion, result);
  return result;
}

async function _processChatbotCore(userQuestion) {
  const intentResult = await getIntentClassification(userQuestion);

  if (isExplicitlyOutOfContext(userQuestion)) {
    return {
      ...buildFallbackGuardrailReply(),
      intent: 'lainnya',
      confidence: intentResult.confidence,
      candidates: intentResult.candidates || [],
      route: 'fallback',
      entities: intentResult.entities || {},
      lowConfidence: true,
      modelType: intentResult.modelType,
    };
  }

  // Bila FastAPI tidak terjangkau / belum disetel -> routing via Keyword Fallback 11 intent
  if (intentResult.source !== 'external_ml_api') {
    console.warn(
      `[Chatbot Intent Fallback] Menggunakan Keyword Fallback 11-intent (${intentResult.fallbackReason || 'INTENT_MODEL_API_URL_UNAVAILABLE'}).`
    );
    const fallbackMeta = {
      intent: intentResult.intent,
      confidence: intentResult.confidence,
      candidates: intentResult.candidates || [{ intent: intentResult.intent, confidence: intentResult.confidence }],
      route: intentResult.route || 'fallback',
      entities: intentResult.entities || {},
      lowConfidence: true,
      modelType: intentResult.modelType || 'Keyword Fallback (API tidak tersedia)',
      fallbackReason: intentResult.fallbackReason,
    };

    if (fallbackMeta.route === 'action') {
      const actionResp = await buildActionReply(fallbackMeta);
      if (actionResp) {
        return { ...actionResp, ...fallbackMeta };
      }
    }

    if (fallbackMeta.route === 'faq') {
      // Rhoda: meski API intent eksternal belum tersedia, tetap coba Gemini
      // agar AI_API_KEY dari mitra terpakai; RAG opsional, SYSTEM_PROMPT
      // sudah memuat fakta usaha sebagai grounding dasar.
      if ((process.env.AI_API_KEY || '').trim()) {
        const rag = await retrieveFaqPassages(userQuestion);
        const passages =
          rag.ok && rag.grounded && Array.isArray(rag.topPassages) && rag.topPassages.length > 0
            ? rag.topPassages
            : [];
        const gemini = await generateGeminiFaqReply(userQuestion, fallbackMeta, passages);
        if (gemini.ok) {
          return {
            reply: gemini.text,
            source: 'gemini_api',
            suggestedAction: getSuggestedActionForIntent(fallbackMeta.intent),
            ...fallbackMeta,
          };
        }
        console.warn(
          `[Chatbot Gemini Fallback] Route FAQ fallback gagal memanggil Gemini (${gemini.reason}), memakai FAQ template.`
        );
      }

      const faqResp = await buildFaqTemplateReply(fallbackMeta.intent);
      if (faqResp) {
        return { ...faqResp, ...fallbackMeta };
      }
    }

    return {
      ...buildFallbackGuardrailReply(),
      ...fallbackMeta,
    };
  }

  const meta = {
    intent: intentResult.intent,
    confidence: intentResult.confidence,
    candidates: intentResult.candidates || [],
    route: intentResult.route,
    entities: intentResult.entities || {},
    lowConfidence: Boolean(intentResult.lowConfidence),
    modelType: intentResult.modelType,
    ...(intentResult.urgency ? { urgency: intentResult.urgency, sentiment: intentResult.sentiment } : {}),
  };

  if (intentResult.route === 'fallback') {
    return {
      ...buildFallbackGuardrailReply(),
      ...meta,
    };
  }

  if (intentResult.route === 'clarification') {
    return {
      ...buildClarificationReply(intentResult),
      ...meta,
    };
  }

  if (intentResult.route === 'action') {
    const actionResp = await buildActionReply(intentResult);
    if (actionResp) {
      return {
        ...actionResp,
        ...meta,
      };
    }
  }

  // route === 'faq': lakukan retrieval RAG atas faq_knowledge.json bila tersedia,
  // suntikkan pasase ke Gemini bila AI_API_KEY aktif, atau susun jawaban template tergrounding;
  // jika skor retrieval di bawah ambang atau gagal -> fallback ke FAQ template resmi.
  const rag = intentResult.intent === 'sapaan' ? { ok: false } : await retrieveFaqPassages(userQuestion);
  const useRag = Boolean(rag.ok && rag.grounded && Array.isArray(rag.topPassages) && rag.topPassages.length > 0);
  const ragMeta = useRag
    ? {
        rag: {
          grounded: true,
          bestScore: rag.bestScore,
          threshold: rag.threshold,
          passages: rag.topPassages.map((p) => ({ id: p.id, title: p.title, score: p.score })),
        },
      }
    : {};

  const groundedTemplateFaq = useRag ? buildGroundedRagTemplateReply(intentResult.intent, rag.topPassages) : null;
  const templateFaq = groundedTemplateFaq || (await buildFaqTemplateReply(intentResult.intent));

  if ((process.env.AI_API_KEY || '').trim()) {
    const gemini = await generateGeminiFaqReply(userQuestion, intentResult, useRag ? rag.topPassages : []);
    if (gemini.ok) {
      return {
        reply: gemini.text,
        source: useRag ? 'gemini_rag_api' : 'gemini_api',
        suggestedAction: getSuggestedActionForIntent(intentResult.intent),
        ...ragMeta,
        ...meta,
      };
    }
    console.warn(`[Chatbot Gemini Fallback] Gagal memanggil Gemini (${gemini.reason}), beralih ke FAQ template.`);
    if (templateFaq) {
      return {
        ...templateFaq,
        reply: `${templateFaq.reply}\n\n(Catatan: jawaban ditampilkan dari panduan FAQ resmi karena layanan asisten generatif sedang tidak tersedia.)`,
        source: useRag ? 'rag_template_after_gemini_error' : 'faq_template_after_gemini_error',
        ...ragMeta,
        ...meta,
      };
    }
  }

  if (templateFaq) {
    return {
      ...templateFaq,
      ...ragMeta,
      ...meta,
    };
  }

  return {
    ...buildFallbackGuardrailReply(),
    ...meta,
  };
}

function buildScoreDescriptor(scorePercent) {
  const clamped = Math.max(0, Math.min(100, Math.round(scorePercent)));
  if (clamped >= 80) {
    return {
      scorePercent: clamped,
      level: 'Sangat Ramai (Peak)',
      color: 'red',
      recommendation: 'Kebutuhan staf penuh, siapkan pencahayaan maksimal & kebersihan shower.',
    };
  }
  if (clamped >= 60) {
    return {
      scorePercent: clamped,
      level: 'Ramai',
      color: 'amber',
      recommendation: 'Slot mulai padat, disarankan customer booking 2-3 hari sebelumnya.',
    };
  }
  if (clamped >= 40) {
    return {
      scorePercent: clamped,
      level: 'Sedang',
      color: 'blue',
      recommendation: 'Keterisian stabil, cocok untuk latihan rutin dan sparing.',
    };
  }
  return {
    scorePercent: clamped,
    level: 'Rendah',
    color: 'emerald',
    recommendation: 'Waktu ideal untuk promo harga siang atau sewa komunitas.',
  };
}

function normalizeScorePercent(rawScore) {
  const num = Number(rawScore);
  if (Number.isNaN(num)) return null;
  if (num >= 0 && num <= 1) return Math.round(num * 100);
  return Math.max(0, Math.min(100, Math.round(num)));
}

/**
 * Bangun 7 hari fallback prediksi harian dimulai dari dateStr (YYYY-MM-DD)
 * agar kartu "Prediksi Hari Ini" & diagram batang 7 hari tetap jalan meski FastAPI offline.
 */
function buildFallbackDailyForecast(startDateStr, days = 7) {
  const namaHari = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const [y, m, d] = startDateStr.split('-').map(Number);
  const baseDate = new Date(Date.UTC(y, m - 1, d));
  const list = [];

  for (let i = 0; i < days; i++) {
    const dt = new Date(baseDate.getTime() + i * 86400000);
    const iso = dt.toISOString().split('T')[0];
    const weekend = isWeekend(iso);
    const holiday = getHolidayInfo(iso);

    let estHours = 5.4;
    if (weekend) estHours = 8.8;
    if (holiday.isHoliday) estHours = Math.max(estHours, 9.5);

    list.push({
      tanggal: iso,
      hari: namaHari[dt.getUTCDay()],
      is_weekend: weekend ? 1 : 0,
      is_libur_nasional: holiday.isHoliday ? 1 : 0,
      prediksi_jam_tersewa: Number(estHours.toFixed(1)),
    });
  }
  return list;
}

/**
 * Metrik default sesuai rapor JSON model terbaru (models/metrics_*.json)
 */
function buildDefaultAccuracyMetrics() {
  return {
    mae: 1.091,
    rmse: 1.391,
    rata_rata_meleset_jam: 1.1,
    kalimat_rata_rata: 'Secara rata-rata, prediksi meleset sekitar 1.1 jam dari kenyataan.',
    fitur_dipakai: ['ada_booking_event', 'is_weekend', 'is_libur_nasional'],
    model_harian: {
      utama: {
        nama: 'XGBoost Regressor (Model Utama)',
        mae: 1.091,
        rmse: 1.391,
        fitur_dipakai: ['ada_booking_event', 'is_weekend', 'is_libur_nasional'],
      },
      pembanding: {
        nama: 'AutoARIMA (Pembanding)',
        mae: 2.42,
        rmse: 3.7,
      },
    },
    model_per_jam: {
      utama: {
        nama: 'XGBoost Classifier (Model Utama)',
        accuracy: 0.8103,
        brier_score: 0.1423,
        roc_auc: 0.8298,
        log_loss: 0.4478,
        fitur_dipakai: ['slot_jam', 'is_weekend', 'is_libur_nasional'],
      },
      pembanding: {
        nama: 'Logistic Regression (Pembanding)',
        accuracy: 0.7048,
        brier_score: 0.1766,
        roc_auc: 0.7669,
        log_loss: 0.5263,
      },
    },
  };
}

/**
 * Model Prediksi Keramaian (Crowd Prediction) — Local Fallback Engine
 * Jam operasional: 06:00 s/d 23:00 (tutup 24:00)
 */
async function predictCrowd(dateStr, optionalHour = null) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const err = new Error('Parameter tanggal wajib berformat YYYY-MM-DD.');
    err.statusCode = 400;
    throw err;
  }

  if (optionalHour !== null && optionalHour !== undefined) {
    const h = parseInt(optionalHour, 10);
    if (isNaN(h) || h < OPERATIONAL_HOURS.MIN_SLOT || h > OPERATIONAL_HOURS.MAX_SLOT) {
      const err = new Error(
        `Jam ${optionalHour} di luar rentang operasional. Jam operasional penyewaan adalah ${String(OPERATIONAL_HOURS.MIN_SLOT).padStart(2, '0')}:00 hingga ${String(OPERATIONAL_HOURS.MAX_SLOT).padStart(2, '0')}:00 (tutup ${String(OPERATIONAL_HOURS.END).padStart(2, '0')}:00).`
      );
      err.statusCode = 400;
      throw err;
    }
  }

  const holiday = getHolidayInfo(dateStr);
  const weekend = isWeekend(dateStr);

  // Ambil booking aktual pada tanggal tersebut (dibungkus try/catch agar tetap jalan tanpa APPWRITE_API_KEY di lokal)
  let existingBookings = [];
  try {
    existingBookings = await listAll(TABLES.bookings, [
      sdk.Query.equal('date', dateStr),
      sdk.Query.notEqual('booking_status', 'Dibatalkan'),
    ]);
  } catch (err) {
    console.warn('[Crowd Prediction] Melewati pembacaan Appwrite bookings:', err.message);
    existingBookings = [];
  }

  const hourlyPredictions = [];

  for (let hour = OPERATIONAL_HOURS.MIN_SLOT; hour <= OPERATIONAL_HOURS.MAX_SLOT; hour++) {
    let baseScore = 25;
    if (hour >= 6 && hour < 8) baseScore = 20;
    if (hour >= 10 && hour < 14) baseScore = 38;
    if (hour >= 14 && hour < 17) baseScore = 55;
    if (hour >= 17 && hour < 20) baseScore = 88;
    if (hour >= 20 && hour <= 21) baseScore = 75;
    if (hour >= 22 && hour <= 23) baseScore = 52;

    if (weekend) {
      baseScore = Math.min(100, baseScore + (hour < 17 ? 28 : 10));
    }
    if (holiday.isHoliday) {
      baseScore = Math.min(100, baseScore + (hour < 17 ? 32 : 12));
    }

    const isBooked = existingBookings.some((b) => hour >= b.start_hour && hour < b.end_hour);
    if (isBooked) {
      baseScore = Math.max(baseScore, 95);
    }

    const descriptor = buildScoreDescriptor(baseScore);

    hourlyPredictions.push({
      hour,
      timeLabel: `${String(hour).padStart(2, '0')}:00 - ${String(hour + 1).padStart(2, '0')}:00`,
      scorePercent: descriptor.scorePercent,
      level: descriptor.level,
      color: descriptor.color,
      isBooked,
      recommendation: descriptor.recommendation,
    });
  }

  if (optionalHour !== null && optionalHour !== undefined) {
    const h = parseInt(optionalHour, 10);
    const specific = hourlyPredictions.find((p) => p.hour === h);
    return {
      date: dateStr,
      isWeekend: weekend,
      holiday,
      specificHour: specific,
    };
  }

  const dailyForecast = buildFallbackDailyForecast(dateStr, 7);
  const accuracyMetrics = buildDefaultAccuracyMetrics();

  const modelComparison = {
    randomForest: {
      modelName: 'XGBoost Classifier (Model Utama)',
      accuracy: 0.8103,
      precision: 0.812,
      recall: 0.805,
      f1Score: 0.808,
      rocAuc: 0.8298,
      status: 'Aktif Dipakai',
      notes: 'Model utama time series per jam dengan fitur slot_jam, is_weekend, dan is_libur_nasional.',
    },
    logisticRegression: {
      modelName: 'Logistic Regression (Model Baseline)',
      accuracy: 0.7048,
      precision: 0.701,
      recall: 0.695,
      f1Score: 0.698,
      rocAuc: 0.7669,
      status: 'Pembanding',
      notes: 'Baseline klasifikasi linear untuk perbandingan performa slot per jam.',
    },
  };

  return {
    date: dateStr,
    isWeekend: weekend,
    holiday,
    predictions: hourlyPredictions,
    todayForecast: dailyForecast[0],
    dailyForecast,
    accuracyMetrics,
    peakHoursSummary: '17:00 - 21:00 WIB',
    modelComparison,
  };
}

/**
 * Klasifikasi Maksud Pesan Customer (Safe Keyword Template Fallback)
 */
function classifyIntent(text) {
  if (!text || typeof text !== 'string' || text.trim().length === 0) {
    const err = new Error('Teks pesan untuk klasifikasi tidak boleh kosong.');
    err.statusCode = 400;
    throw err;
  }

  const t = text.toLowerCase();

  const intentRules = [
    {
      intent: 'Tanya Tarif / Harga',
      keywords: ['tarif', 'harga', 'biaya', 'berapa', 'sewa', 'bayar berapa', 'price', 'ongkos'],
      suggestedAction: 'Tampilkan tabel tarif sewa futsal dan gedung serbaguna.',
      baseConfidence: 0.94,
    },
    {
      intent: 'Cek Ketersediaan Jadwal',
      keywords: ['jadwal', 'kosong', 'tersedia', 'jam berapa', 'slot', 'sisa', 'malam ini ada', 'besok buka'],
      suggestedAction: 'Buka grid jadwal tanggal yang ditanyakan.',
      baseConfidence: 0.92,
    },
    {
      intent: 'Pemesanan Lapangan / Booking',
      keywords: ['pesan', 'booking', 'sewa lapangan', 'boking', 'mau main', 'daftarin', 'keep'],
      suggestedAction: 'Buka formulir pemesanan slot jadwal.',
      baseConfidence: 0.95,
    },
    {
      intent: 'Konfirmasi & Status Pembayaran QRIS',
      keywords: ['qris', 'sudah transfer', 'bukti bayar', 'lunas', 'status pesanan', 'cek booking', 'kode'],
      suggestedAction: 'Arahkan ke fitur pelacakan status pembayaran QRIS.',
      baseConfidence: 0.91,
    },
    {
      intent: 'Sewa Gedung Serbaguna (Acara)',
      keywords: ['serbaguna', 'acara', 'event', 'syukuran', 'nikahan', 'pernikahan', 'gathering', 'senam', 'aula'],
      suggestedAction: 'Berikan informasi paket gedung serbaguna Rp 300rb/jam beserta sound system.',
      baseConfidence: 0.93,
    },
    {
      intent: 'Fasilitas & Lokasi',
      keywords: ['fasilitas', 'alamat', 'lokasi', 'tempat', 'parkir', 'toilet', 'shower', 'musholla', 'dimana'],
      suggestedAction: 'Tampilkan daftar fasilitas dan peta lokasi Lasdo Family Futsal.',
      baseConfidence: 0.89,
    },
    {
      intent: 'Pembatalan / Reschedule',
      keywords: ['batal', 'cancel', 'ganti jam', 'ganti hari', 'reschedule', 'undur', 'mundur'],
      suggestedAction: 'Tampilkan syarat pembatalan maksimal H-1 dan hubungi pengelola.',
      baseConfidence: 0.88,
    },
  ];

  let bestMatch = null;
  let maxScore = 0;
  let matchedKeywords = [];

  for (const rule of intentRules) {
    const hits = rule.keywords.filter((kw) => t.includes(kw));
    if (hits.length > 0) {
      if (hits.length > maxScore) {
        maxScore = hits.length;
        bestMatch = rule;
        matchedKeywords = hits;
      }
    }
  }

  if (bestMatch) {
    return {
      text,
      intent: bestMatch.intent,
      confidence: Math.min(0.98, bestMatch.baseConfidence + (maxScore - 1) * 0.02),
      matchedKeywords,
      suggestedAction: bestMatch.suggestedAction,
    };
  }

  return {
    text,
    intent: 'Informasi Umum / Lainnya',
    confidence: 0.65,
    matchedKeywords: [],
    suggestedAction: 'Teruskan ke asisten virtual FAQ atau hubungi pengelola WhatsApp.',
  };
}

/**
 * Prediksi Keramaian via External ML REST API (CROWD_MODEL_API_URL) dengan fallback lokal aman.
 */
async function getCrowdPrediction(dateStr, optionalHour = null) {
  const fallback = await predictCrowd(dateStr, optionalHour);
  const rawUrl = normalizeMlApiBase(process.env.CROWD_MODEL_API_URL);

  if (!rawUrl) {
    return {
      ...fallback,
      source: 'local_fallback',
    };
  }

  const baseRoot = rawUrl.replace(/\/(forecast-hourly|forecast|akurasi)$/i, '');
  const hourlyUrl = /\/forecast-hourly$/i.test(rawUrl) ? rawUrl : `${baseRoot}/forecast-hourly`;
  const forecastUrl = `${baseRoot}/forecast`;
  const akurasiUrl = `${baseRoot}/akurasi`;

  const mergeWithRemote = (baseItem, remoteItem) => {
    const rawScore = remoteItem.scorePercent;
    const normalized = normalizeScorePercent(rawScore);
    if (normalized === null) return baseItem;
    const finalScore = baseItem.isBooked ? Math.max(normalized, 95) : normalized;
    const descriptor = buildScoreDescriptor(finalScore);
    return {
      ...baseItem,
      scorePercent: descriptor.scorePercent,
      level: remoteItem.level || descriptor.level,
      color: descriptor.color,
      recommendation: remoteItem.recommendation || descriptor.recommendation,
    };
  };

  try {
    if (optionalHour !== null && optionalHour !== undefined) {
      const h = parseInt(optionalHour, 10);
      const hourlyRes = await fetch(`${hourlyUrl}?date=${encodeURIComponent(dateStr)}`, {
        signal: AbortSignal.timeout(5000),
      });
      if (!hourlyRes.ok) throw new Error(`HTTP ${hourlyRes.status}`);
      const json = await hourlyRes.json();
      const payload = json && typeof json === 'object' && json.data ? json.data : json;
      const listJam =
        Array.isArray(payload?.semua_jam) && payload.semua_jam.length > 0
          ? payload.semua_jam
          : Array.isArray(payload?.top_jam_teramai)
          ? payload.top_jam_teramai
          : [];
      const found = listJam.find((item) => Number(item.slot_jam) === h);
      if (found) {
        return {
          ...fallback,
          specificHour: mergeWithRemote(fallback.specificHour, {
            hour: h,
            scorePercent: found.persen ?? found.probabilitas ?? found.score,
            level: found.tingkat_keramaian || found.level,
          }),
          source: 'external_ml_api',
        };
      }
      return {
        ...fallback,
        source: 'external_ml_api',
      };
    }

    const [hourlySettled, forecastSettled, akurasiSettled] = await Promise.allSettled([
      fetch(`${hourlyUrl}?date=${encodeURIComponent(dateStr)}`, {
        signal: AbortSignal.timeout(5000),
      }),
      fetch(`${forecastUrl}?start_date=${encodeURIComponent(dateStr)}&days=7`, {
        signal: AbortSignal.timeout(5000),
      }),
      fetch(akurasiUrl, {
        signal: AbortSignal.timeout(5000),
      }),
    ]);

    if (hourlySettled.status !== 'fulfilled' || !hourlySettled.value.ok) {
      const status = hourlySettled.status === 'fulfilled' ? hourlySettled.value.status : 'NETWORK_ERR';
      throw new Error(`HOURLY_${status}`);
    }

    const hourlyJson = await hourlySettled.value.json();
    const hourlyPayload =
      hourlyJson && typeof hourlyJson === 'object' && hourlyJson.data ? hourlyJson.data : hourlyJson;

    const jamItems =
      Array.isArray(hourlyPayload?.semua_jam) && hourlyPayload.semua_jam.length > 0
        ? hourlyPayload.semua_jam
        : Array.isArray(hourlyPayload?.top_jam_teramai)
        ? hourlyPayload.top_jam_teramai
        : [];

    if (jamItems.length === 0) {
      throw new Error('EMPTY_FORECAST_HOURLY');
    }

    const remoteMap = new Map();
    for (const item of jamItems) {
      const h = Number(item.slot_jam);
      if (!Number.isNaN(h)) {
        remoteMap.set(h, {
          hour: h,
          scorePercent: item.persen ?? item.probabilitas ?? item.score,
          level: item.tingkat_keramaian || item.level,
          recommendation: item.recommendation,
        });
      }
    }

    const mergedPredictions = fallback.predictions.map((baseItem) => {
      const remoteItem = remoteMap.get(baseItem.hour);
      return remoteItem ? mergeWithRemote(baseItem, remoteItem) : baseItem;
    });

    const sortedByScore = [...mergedPredictions].sort((a, b) => b.scorePercent - a.scorePercent);
    const topPeak = sortedByScore[0];
    const peakHoursSummary = topPeak
      ? `${String(topPeak.hour).padStart(2, '0')}:00 - ${String(topPeak.hour + 1).padStart(2, '0')}:00 WIB (${topPeak.scorePercent}%)`
      : fallback.peakHoursSummary;

    let dailyForecast = fallback.dailyForecast;
    let todayForecast = fallback.todayForecast;
    if (forecastSettled.status === 'fulfilled' && forecastSettled.value.ok) {
      const fJson = await forecastSettled.value.json();
      const fPayload = fJson && typeof fJson === 'object' && fJson.data ? fJson.data : fJson;
      if (Array.isArray(fPayload?.prediksi_7_hari) && fPayload.prediksi_7_hari.length > 0) {
        dailyForecast = fPayload.prediksi_7_hari;
        todayForecast = fPayload.prediksi_hari_ini || fPayload.prediksi_7_hari[0];
      }
    }

    let accuracyMetrics = fallback.accuracyMetrics;
    if (akurasiSettled.status === 'fulfilled' && akurasiSettled.value.ok) {
      const aJson = await akurasiSettled.value.json();
      const aPayload = aJson && typeof aJson === 'object' && aJson.data ? aJson.data : aJson;
      if (typeof aPayload?.mae === 'number') {
        accuracyMetrics = {
          mae: aPayload.mae,
          rmse: aPayload.rmse ?? fallback.accuracyMetrics.rmse,
          rata_rata_meleset_jam:
            aPayload.penjelasan?.rata_rata_meleset_jam ?? Number(aPayload.mae.toFixed(1)),
          kalimat_rata_rata:
            aPayload.penjelasan?.kalimat_rata_rata ??
            `Secara rata-rata, prediksi meleset sekitar ${aPayload.mae.toFixed(1)} jam dari kenyataan.`,
          fitur_dipakai: aPayload.fitur_dipakai || fallback.accuracyMetrics.fitur_dipakai,
          model_harian: aPayload.model_harian || fallback.accuracyMetrics.model_harian,
          model_per_jam: aPayload.model_per_jam || fallback.accuracyMetrics.model_per_jam,
        };
      }
    }

    return {
      ...fallback,
      predictions: mergedPredictions,
      todayForecast,
      dailyForecast,
      accuracyMetrics,
      peakHoursSummary,
      source: 'external_ml_api',
    };
  } catch (err) {
    try {
      const legacyUrl = `${baseRoot}/predict`;
      const legacyRes = await fetch(legacyUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: dateStr, hour: optionalHour }),
        signal: AbortSignal.timeout(3000),
      });
      if (legacyRes.ok) {
        const legacyJson = await legacyRes.json();
        if (Array.isArray(legacyJson?.predictions) && legacyJson.predictions.length > 0) {
          const legacyMap = new Map();
          for (const item of legacyJson.predictions) {
            const h = Number(item.hour ?? item.slot_jam);
            if (!Number.isNaN(h)) {
              legacyMap.set(h, {
                hour: h,
                scorePercent: item.scorePercent ?? item.probability ?? item.persen,
                level: item.level,
                recommendation: item.recommendation,
              });
            }
          }
          const mergedLegacy = fallback.predictions.map((baseItem) => {
            const rItem = legacyMap.get(baseItem.hour);
            return rItem ? mergeWithRemote(baseItem, rItem) : baseItem;
          });
          return {
            ...fallback,
            predictions: mergedLegacy,
            peakHoursSummary: legacyJson.peakHoursSummary || fallback.peakHoursSummary,
            source: 'external_ml_api',
          };
        }
      }
    } catch (_) {
      // Abaikan dan lanjut ke local_fallback
    }

    console.warn('[Crowd ML API Error - Switching to Fallback]', err.message);
  }

  return {
    ...fallback,
    source: 'local_fallback',
  };
}

/**
 * Klasifikasi Maksud Pesan via FastAPI REST API (INTENT_MODEL_API_URL) dengan fallback template aman.
 */
async function getIntentClassification(text) {
  if (!text || typeof text !== 'string' || text.trim().length === 0) {
    const err = new Error('Teks pesan untuk klasifikasi tidak boleh kosong.');
    err.statusCode = 400;
    throw err;
  }

  const cleanText = text.trim();
  if (cleanText.length > MAX_MESSAGE_LENGTH) {
    const err = new Error(`Panjang pesan maksimal ${MAX_MESSAGE_LENGTH} karakter.`);
    err.statusCode = 400;
    throw err;
  }
  const fallback = classifyIntent11Fallback(cleanText);
  const intentUrl = resolveIntentApiUrl();

  if (!intentUrl) {
    console.warn('[Intent ML API] INTENT_MODEL_API_URL belum disetel, beralih ke Keyword Fallback 11-intent.');
    return {
      ...fallback,
      source: 'local_fallback',
      fallbackReason: 'INTENT_MODEL_API_URL_NOT_SET',
    };
  }

  try {
    const res = await fetch(intentUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: cleanText, text: cleanText }),
      signal: AbortSignal.timeout(INTENT_API_TIMEOUT_MS),
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const json = await res.json();
    const payload = json && typeof json === 'object' && json.data ? json.data : json;

    if (payload && typeof payload.intent === 'string' && payload.intent.trim()) {
      const rawConf = Number(payload.confidence);
      const confidence = Number.isNaN(rawConf)
        ? fallback.confidence
        : rawConf > 1
        ? Math.min(1, rawConf / 100)
        : Math.max(0, Math.min(1, rawConf));

      const intent = payload.intent.trim();
      let sentiment = null;
      if (intent === 'komplain') {
        sentiment = await classifySentimentUrgency(cleanText);
      }
      const urgency = sentiment?.urgency;
      const baseAction = payload.suggestedAction || getSuggestedActionForIntent(intent);
      const suggestedAction =
        intent === 'komplain' && urgency === 'tinggi'
          ? 'Hubungi Admin Segera (Prioritas Tinggi)'
          : baseAction;

      return {
        text: cleanText,
        message: payload.message || cleanText,
        intent,
        confidence,
        candidates: Array.isArray(payload.candidates) ? payload.candidates : [{ intent, confidence }],
        route: payload.route || 'faq',
        entities: payload.entities && typeof payload.entities === 'object' ? payload.entities : {},
        lowConfidence: Boolean(payload.lowConfidence),
        modelType: payload.modelType || 'FastAPI Intent Classifier',
        matchedKeywords: Array.isArray(payload.matchedKeywords)
          ? payload.matchedKeywords
          : fallback.matchedKeywords,
        suggestedAction,
        ...(urgency ? { urgency, sentiment } : {}),
        source: 'external_ml_api',
      };
    }

    throw new Error('INVALID_INTENT_PAYLOAD');
  } catch (err) {
    console.warn('[Intent ML API Error - Switching to Keyword Fallback 11-intent]', err.message);
    const isTimeout = err?.name === 'TimeoutError' || /timeout|aborted/i.test(err?.message || '');
    return {
      ...fallback,
      source: 'local_fallback',
      fallbackReason: isTimeout ? 'INTENT_API_TIMEOUT' : 'INTENT_API_UNAVAILABLE',
    };
  }
}


async function processChatbotMessage(message) {
  const result = await processChatbotMessageInner(message);
  if (result && typeof result.reply === 'string') {
    result.reply = stripMarkdown(result.reply);
  }
  return result;
}

module.exports = {
  processChatbotMessage,
  predictCrowd,
  getCrowdPrediction,
  classifyIntent,
  getIntentClassification,
};
