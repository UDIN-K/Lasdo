"""
Consistent Indonesian NLP preprocessing, entity extraction, and routing logic
for the Lasdo Family Futsal intent classification pipeline and FastAPI service.
Supports chat-style slang/vowel-drop normalization, selective stopword removal,
PySastrawi stemming, and regex entity extraction.
"""

from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Tuple
try:
    from zoneinfo import ZoneInfo

    JAKARTA_TZ = ZoneInfo("Asia/Jakarta")
except Exception:
    JAKARTA_TZ = timezone(timedelta(hours=7))

from Sastrawi.Stemmer.StemmerFactory import StemmerFactory

FAQ_INTENTS = frozenset({
    "sapaan",
    "tanya_harga",
    "tanya_fasilitas",
    "tanya_lokasi_jam",
})

ACTION_INTENTS = frozenset({
    "cek_ketersediaan",
    "booking",
    "ubah_jadwal",
    "batalkan_booking",
    "status_pembayaran",
    "komplain",
})

# Kata tanya, negasi, dan kata kunci domain yang WAJIB dipertahankan saat stopword removal
PROTECTED_WORDS = frozenset({
    "berapa", "kapan", "dimana", "mana", "bagaimana", "siapa", "apa", "mengapa", "kenapa",
    "tidak", "belum", "jangan", "bukan",
    "bisa", "dapat", "boleh", "sudah", "ada", "masih",
    "batal", "ubah", "ganti", "pindah", "geser", "undur", "maju", "reschedule",
    "pesan", "booking", "sewa", "order", "cek", "status", "lunas", "bayar", "transfer",
    "qris", "uang", "harga", "tarif", "biaya", "diskon", "dp", "jadwal", "slot",
    "kosong", "tersedia", "penuh", "ramai", "sepi", "padat", "buka", "tutup", "jam",
    "alamat", "lokasi", "rute", "patokan", "fasilitas", "aturan", "sepatu", "rokok",
    "bersih", "bagus", "terang", "aman", "luas", "gratis",
    "halo", "hai", "selamat", "pagi", "siang", "sore", "malam", "permisi",
    "assalamualaikum", "punten", "komplain", "keluhan", "rusak", "kotor", "mati",
    "kecewa", "bau", "bocor", "licin", "mampet", "bolong", "sobek", "kempes",
    "__booking_code__", "__phone_number__", "__time__", "__date__",
})

# Stopword selektif (hanya partikel/kata sambung/pronoun pengisi yang netral)
SELECTIVE_STOPWORDS = frozenset({
    "yang", "dan", "di", "ke", "dari", "pada", "untuk", "buat", "dengan", "sama",
    "atau", "ini", "itu", "tersebut", "saya", "aku", "kami", "kita", "kamu", "dia",
    "mereka", "ya", "yah", "dong", "nih", "sih", "kok", "deh", "kan", "lah", "pun",
    "aja", "saja", "kalau", "kalo", "jika", "bila", "apabila", "soalnya", "tentang",
    "mengenai", "seputar", "adalah", "ialah", "yaitu", "seperti", "kayak", "dalam",
    "nya", "kah", "tuh", "yak", "yha", "cuy", "wkwk", "wkwkwk", "hehe", "hmm",
}) - PROTECTED_WORDS

# Kamus normalisasi slang, singkatan tanpa vokal, dan typo chat Indonesia (>= 140 entri)
SLANG_MAP: Dict[str, str] = {
    # Kata tanya & negasi
    "brp": "berapa",
    "brpa": "berapa",
    "brapa": "berapa",
    "berpa": "berapa",
    "kpn": "kapan",
    "kpan": "kapan",
    "dmn": "dimana",
    "dmna": "dimana",
    "dimn": "dimana",
    "gmn": "bagaimana",
    "gmna": "bagaimana",
    "gimana": "bagaimana",
    "gmana": "bagaimana",
    "bgmn": "bagaimana",
    "knp": "kenapa",
    "knpa": "kenapa",
    "napa": "kenapa",
    "ga": "tidak",
    "gak": "tidak",
    "gk": "tidak",
    "tdk": "tidak",
    "nggak": "tidak",
    "ngga": "tidak",
    "enggak": "tidak",
    "engga": "tidak",
    "ndak": "tidak",
    "nda": "tidak",
    "kagak": "tidak",
    "blm": "belum",
    "blum": "belum",
    "belom": "belum",
    "jgn": "jangan",
    "bkn": "bukan",
    # Kata kerja bantu & status
    "bs": "bisa",
    "bsa": "bisa",
    "blh": "boleh",
    "dpt": "dapat",
    "udh": "sudah",
    "udah": "sudah",
    "sdh": "sudah",
    "uda": "sudah",
    "msh": "masih",
    "msih": "masih",
    "avail": "tersedia",
    "available": "tersedia",
    "avl": "tersedia",
    "ready": "tersedia",
    "hrs": "harus",
    "hrus": "harus",
    "wjb": "wajib",
    "wajib": "wajib",
    "mw": "mau",
    "pgn": "ingin",
    "pngn": "ingin",
    "pengen": "ingin",
    "bth": "butuh",
    "prlu": "perlu",
    # Waktu & tanggal
    "bsk": "besok",
    "bsok": "besok",
    "besk": "besok",
    "mlm": "malam",
    "malem": "malam",
    "mlam": "malam",
    "pgi": "pagi",
    "sre": "sore",
    "sng": "siang",
    "skrg": "sekarang",
    "skrang": "sekarang",
    "ntar": "nanti",
    "ntr": "nanti",
    "nnti": "nanti",
    "kmrn": "kemarin",
    "kmren": "kemarin",
    "kmarin": "kemarin",
    "hr": "hari",
    "hri": "hari",
    "tgl": "tanggal",
    "tggl": "tanggal",
    "bln": "bulan",
    "thn": "tahun",
    "jm": "jam",
    "pkl": "pukul",
    "wkt": "waktu",
    "wktu": "waktu",
    "smpe": "sampai",
    "sampe": "sampai",
    "smp": "sampai",
    "sampai": "sampai",
    "snn": "senin",
    "slsa": "selasa",
    "rbu": "rabu",
    "kms": "kamis",
    "jmt": "jumat",
    "sbtu": "sabtu",
    "mnggu": "minggu",
    "mggu": "minggu",
    "wknd": "weekend",
    "libur": "libur",
    "lbur": "libur",
    # Tempat, layanan & fasilitas
    "lpgn": "lapangan",
    "lpangan": "lapangan",
    "lpngn": "lapangan",
    "lapngan": "lapangan",
    "lap": "lapangan",
    "lapangannya": "lapangan",
    "futsl": "futsal",
    "ftsl": "futsal",
    "futsall": "futsal",
    "gdg": "gedung",
    "gdng": "gedung",
    "gedungnya": "gedung",
    "sbguna": "serbaguna",
    "serbagunanya": "serbaguna",
    "aulanya": "aula",
    "tmpt": "tempat",
    "tpt": "tempat",
    "tempatnya": "tempat",
    "almt": "alamat",
    "alamatnya": "alamat",
    "lks": "lokasi",
    "lksi": "lokasi",
    "lokasinya": "lokasi",
    "fslts": "fasilitas",
    "fasilitasnya": "fasilitas",
    "toiletnya": "toilet",
    "kmr": "kamar",
    "mnd": "mandi",
    "mandinya": "mandi",
    "showernya": "shower",
    "prkr": "parkir",
    "prkiran": "parkir",
    "parkiran": "parkir",
    "parkirannya": "parkir",
    "mshl": "musholla",
    "mushola": "musholla",
    "mushollanya": "musholla",
    "kntn": "kantin",
    "kantinnya": "kantin",
    "rmpt": "rumput",
    "rumputnya": "rumput",
    "lmpu": "lampu",
    "lampunya": "lampu",
    "bolanya": "bola",
    "rompinya": "rompi",
    "airnya": "air",
    "wifinya": "wifi",
    "acnya": "ac",
    "lantainya": "lantai",
    "jaringnya": "jaring",
    # Harga, pembayaran, booking, jadwal, komplain
    "duit": "uang",
    "uangnya": "uang",
    "hrg": "harga",
    "hrga": "harga",
    "hargaa": "harga",
    "harganya": "harga",
    "trf": "tarif",
    "tarifnya": "tarif",
    "bya": "biaya",
    "biayanya": "biaya",
    "perjam": "per jam",
    "sejam": "satu jam",
    "byr": "bayar",
    "byrn": "bayar",
    "bayarnya": "bayar",
    "pke": "pakai",
    "pkai": "pakai",
    "pake": "pakai",
    "dipake": "pakai",
    "qrisnya": "qris",
    "tf": "transfer",
    "trnsfr": "transfer",
    "rek": "rekening",
    "rekeningnya": "rekening",
    "lns": "lunas",
    "knfrm": "konfirmasi",
    "konfirm": "konfirmasi",
    "m-banking": "mbanking",
    "e-wallet": "ewallet",
    "boking": "booking",
    "bkng": "booking",
    "bokng": "booking",
    "bookingin": "booking",
    "bookingkan": "booking",
    "bookingan": "booking",
    "bokingan": "booking",
    "nywa": "sewa",
    "nyewa": "sewa",
    "swa": "sewa",
    "psn": "pesan",
    "psen": "pesan",
    "pesen": "pesan",
    "pesanan": "pesan",
    "pesanannya": "pesan",
    "rsv": "reservasi",
    "ordr": "order",
    "jdwl": "jadwal",
    "jadwl": "jadwal",
    "jadwalnya": "jadwal",
    "slt": "slot",
    "slotnya": "slot",
    "ksng": "kosong",
    "kosng": "kosong",
    "pnuh": "penuh",
    "rame": "ramai",
    "rmai": "ramai",
    "pdt": "padat",
    "resedul": "reschedule",
    "rescedule": "reschedule",
    "rescedul": "reschedule",
    "reschdl": "reschedule",
    "rsched": "reschedule",
    "gnti": "ganti",
    "pndh": "pindah",
    "pndah": "pindah",
    "pindahin": "pindah",
    "btl": "batal",
    "btlin": "batal",
    "batalin": "batal",
    "bataln": "batal",
    "batalkan": "batal",
    "ngebatalin": "batal",
    "ngebatalkan": "batal",
    "cancel": "batal",
    "cancl": "batal",
    "cancle": "batal",
    "cncl": "batal",
    "dicancel": "batal",
    "gajdi": "gajadi",
    "cekin": "cek",
    "dicek": "cek",
    "kmpln": "komplain",
    "kcewa": "kecewa",
    "brsih": "bersih",
    "ktr": "kotor",
    "rsk": "rusak",
    "mti": "mati",
    "bcr": "bocor",
    "lcn": "licin",
    "bntrk": "bentrok",
    "ongkos": "harga",
    "ongkoss": "harga",
    "lbh": "lebih",
    "rmput": "rumput",
    "tpis": "tipis",
    "lma": "lama",
    "bgs": "bagus",
    "mndi": "mandi",
    "gwang": "gawang",
    "gwangnya": "gawang",
    "rmpi": "rompi",
    "oprasional": "operasional",
    "operasionalnya": "operasional",
    "serlok": "shareloc",
    "bka": "buka",
    "tetep": "tetap",
    "pmbyaran": "bayar",
    "pembayarannya": "bayar",
    "konfrmasi": "konfirmasi",
    "verif": "verifikasi",
    "msk": "masuk",
    # Sapaan, panggilan, konjungsi, partikel netral
    "no": "nomor",
    "nmr": "nomor",
    "wa": "whatsapp",
    "hp": "handphone",
    "min": "admin",
    "mimin": "admin",
    "adminnya": "admin",
    "kak": "kakak",
    "kk": "kakak",
    "bang": "abang",
    "bg": "abang",
    "gan": "juragan",
    "bro": "saudara",
    "sy": "saya",
    "aku": "saya",
    "gw": "saya",
    "gue": "saya",
    "yg": "yang",
    "jg": "juga",
    "jga": "juga",
    "bgt": "banget",
    "bngt": "banget",
    "dgn": "dengan",
    "dg": "dengan",
    "utk": "untuk",
    "untk": "untuk",
    "bt": "buat",
    "krn": "karena",
    "krna": "karena",
    "tp": "tapi",
    "tpi": "tapi",
    "sm": "sama",
    "sma": "sama",
    "dr": "dari",
    "dri": "dari",
    "klo": "kalau",
    "kl": "kalau",
    "klu": "kalau",
    "tny": "tanya",
    "nnya": "tanya",
    "nanya": "tanya",
    "lht": "lihat",
    "liat": "lihat",
    "tlg": "tolong",
    "tlng": "tolong",
    "mhn": "mohon",
    "maen": "main",
    "nyimpen": "simpan",
    "bikin": "buat",
    "donk": "dong",
    "dongs": "dong",
    "sich": "sih",
    "ny": "nya",
    "grts": "gratis",
    "free": "gratis",
    "dobel": "ganda",
    "double": "ganda",
    "prms": "permisi",
    "ass": "assalamualaikum",
    "asslm": "assalamualaikum",
    "askum": "assalamualaikum",
    "slmt": "selamat",
    "dkt": "dekat",
    "deket": "dekat",
    "sblh": "sebelah",
    "skitar": "sekitar",
}

_BOOKING_CODE_RE = re.compile(r"\b(LFF-\d{4}-\d{3})\b", re.IGNORECASE)
_PHONE_RE = re.compile(r"(?:\+?62|0)[\s-]?8[\d\s-]{7,13}")
_ISO_DATE_RE = re.compile(r"\b(\d{4}-\d{2}-\d{2})\b")
_NAMED_DATE_RE = re.compile(
    r"\b(?:tanggal\s+\d{1,2}(?:\s+(?:januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember))?"
    r"|\d{1,2}\s+(?:januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember))\b",
    re.IGNORECASE,
)
_TIME_COLON_RE = re.compile(r"\b([01]?\d|2[0-3])[:.]([0-5]\d)\b")
_TIME_WORD_RE = re.compile(
    r"\b(?:jam|jm|pukul|pkl)\s+(\d{1,2})(?:\s*(pagi|siang|sore|malam|mlm|malem|wib))?\b",
    re.IGNORECASE,
)

_stemmer = StemmerFactory().create_stemmer()
_stem_cache: Dict[str, str] = {}


def _stem_token(token: str) -> str:
    if not token:
        return ""
    if token.startswith("__") and token.endswith("__"):
        return token
    cached = _stem_cache.get(token)
    if cached is not None:
        return cached
    stemmed = _stemmer.stem(token)
    # Jangan biarkan Sastrawi mengosongkan kata pendek yang valid (mis. "p", "dp")
    result = stemmed if stemmed else token
    _stem_cache[token] = result
    return result


def normalize_and_mask(text: str) -> str:
    """
    Urutan normalisasi konsisten:
    1. Case folding
    2. Masking entitas ber-delimiter (kode booking, no WA, tanggal ISO, jam HH:MM)
    3. Normalisasi frasa & slang kamus (menjaga placeholder __...__) SEBELUM masking tanggal/jam berbasis kata
    4. Masking tanggal/jam berbasis kata (jam/pukul <angka>, tanggal <angka>)
    5. Pembersihan tanda baca & spasi (tetap menjaga placeholder __...__)
    """
    if not text or not isinstance(text, str):
        return ""

    clean = text.lower()
    # 1. Masking entitas ber-delimiter sebelum tanda baca dibersihkan
    clean = _BOOKING_CODE_RE.sub(" __booking_code__ ", clean)
    clean = _PHONE_RE.sub(" __phone_number__ ", clean)
    clean = _ISO_DATE_RE.sub(" __date__ ", clean)
    clean = _TIME_COLON_RE.sub(" __time__ ", clean)

    # 2. Normalisasi frasa ber-tanda hubung / multi-kata
    clean = re.sub(r"\bdi\s+mana\b", "dimana", clean)
    clean = re.sub(r"\bm-banking\b", "mbanking", clean)
    clean = re.sub(r"\be-wallet\b", "ewallet", clean)
    clean = re.sub(r"\block\s+jadwal\b", "booking jadwal", clean)
    clean = re.sub(r"\bkeep\s+(?:jadwal|slot)\b", "booking jadwal", clean)

    # 3. Normalisasi tanda baca ringan menjadi spasi sambil menjaga placeholder __...__
    clean = re.sub(r"[^a-z0-9_\s]", " ", clean)
    clean = re.sub(r"\s+", " ", clean).strip()
    if not clean:
        return ""

    # 4. Slang mapping sebelum entity masking tanggal/jam berbasis kata (mis. "tgl 20", "jm 7")
    expanded_tokens: List[str] = []
    for tok in clean.split(" "):
        if not tok:
            continue
        if tok.startswith("__") and tok.endswith("__"):
            expanded_tokens.append(tok)
            continue
        mapped = SLANG_MAP.get(tok, tok)
        expanded_tokens.extend(mapped.split(" "))

    clean = " ".join(expanded_tokens)

    # 5. Entity masking tanggal & jam berbasis kata (setelah slang "tgl"->"tanggal", "jm"->"jam")
    clean = re.sub(r"\b(jam|pukul)\s+\d{1,2}\b", r"\1 __time__", clean)
    clean = _NAMED_DATE_RE.sub(" __date__ ", clean)
    clean = re.sub(r"\s+", " ", clean).strip()
    return clean


def preprocess_text(text: str) -> str:
    """
    Pipeline lengkap konsisten untuk training dan inferensi:
    1. Case folding + entity masking + normalisasi slang
    2. Stopword removal selektif (kata tanya, negasi, domain keywords dipertahankan)
    3. Stemming PySastrawi per token (skip placeholder __...__)
    """
    normalized = normalize_and_mask(text)
    if not normalized:
        return ""

    filtered_tokens = [
        tok
        for tok in normalized.split(" ")
        if tok and tok not in SELECTIVE_STOPWORDS
    ]

    stemmed_tokens = [_stem_token(tok) for tok in filtered_tokens]
    return " ".join(t for t in stemmed_tokens if t)


def _resolve_hour_with_period(hour: int, period: str) -> int:
    p = (period or "").lower()
    if p in ("sore", "malam", "mlm", "malem") and 1 <= hour <= 11:
        return hour + 12
    if p == "siang" and 1 <= hour <= 4:
        return hour + 12
    if not p and 1 <= hour <= 5:
        # Asumsi konteks futsal 06:00-24:00: jam 1..5 kemungkinan 13..17
        return hour + 12
    return hour


def _format_jakarta_date(dt: datetime) -> str:
    return dt.astimezone(JAKARTA_TZ).strftime("%Y-%m-%d") if dt.tzinfo else dt.strftime("%Y-%m-%d")


_COLON_RANGE_RE = re.compile(
    r"\b([01]?\d|2[0-3])[:.]([0-5]\d)\s*(?:-|sampai|hingga|s\/?d)\s*([01]?\d|2[0-3])[:.]([0-5]\d)\b",
    re.IGNORECASE,
)
_WORD_RANGE_RE = re.compile(
    r"\b(?:dari\s+)?(?:jam|jm|pukul|pkl)\s*(\d{1,2})(?:[:.]([0-5]\d))?\s*(pagi|siang|sore|malam|mlm|malem)?\s*"
    r"(?:-|sampai|hingga|s\/?d)\s*(?:jam|jm|pukul|pkl)?\s*(\d{1,2})(?:[:.]([0-5]\d))?\s*"
    r"(pagi|siang|sore|malam|mlm|malem|wib)?\b",
    re.IGNORECASE,
)
_COURT_LETTER_RE = re.compile(
    r"\b(?:lapangan|lpangan|lapangn|lpngn|lpgn|lap\.?)\s+([a-c])\b",
    re.IGNORECASE,
)


def extract_entities(message: str, now: datetime | None = None) -> Dict[str, str]:
    """
    Ekstraksi entitas berbasis regex dalam zona Asia/Jakarta:
    bookingCode, phoneNumber, dateHint, timeHint, courtHint, durationHint.
    """
    entities: Dict[str, str] = {}
    if not message or not isinstance(message, str):
        return entities

    ref = now.astimezone(JAKARTA_TZ) if (now and now.tzinfo) else (now or datetime.now(JAKARTA_TZ))

    booking_match = _BOOKING_CODE_RE.search(message)
    if booking_match:
        entities["bookingCode"] = booking_match.group(1).upper()

    phone_match = _PHONE_RE.search(message)
    if phone_match:
        cleaned_phone = re.sub(r"[\s-]", "", phone_match.group(0))
        if 9 <= len(cleaned_phone) <= 15:
            entities["phoneNumber"] = cleaned_phone

    # Lapangan / Gedung Serbaguna (courtHint)
    if re.search(r"\b(?:gedung\s+serbaguna|serbaguna|aula(?:\s+serbaguna)?)\b", message, re.IGNORECASE):
        entities["courtHint"] = "Gedung Serbaguna"
    else:
        court_match = _COURT_LETTER_RE.search(message)
        if court_match:
            entities["courtHint"] = f"Lapangan {court_match.group(1).upper()}"

    # Durasi sewa (durationHint)
    if re.search(r"\bsetengah\s+jam\b", message, re.IGNORECASE):
        entities["durationHint"] = "30 menit"
    elif re.search(r"\bsejam\b", message, re.IGNORECASE):
        entities["durationHint"] = "1 jam"
    else:
        dur_hour = re.search(r"\b(\d{1,2})\s*jam\b", message, re.IGNORECASE)
        dur_min = re.search(r"\b(\d{1,3})\s*(?:menit|mnt)\b", message, re.IGNORECASE)
        if dur_hour:
            entities["durationHint"] = f"{int(dur_hour.group(1))} jam"
        elif dur_min:
            entities["durationHint"] = f"{int(dur_min.group(1))} menit"

    # Tanggal relatif & ISO (dateHint di Asia/Jakarta)
    iso_match = _ISO_DATE_RE.search(message)
    if iso_match:
        entities["dateHint"] = iso_match.group(1)
    elif re.search(r"\b(?:minggu|mnggu|pekan)\s+depan\b", message, re.IGNORECASE):
        entities["dateHint"] = _format_jakarta_date(ref + timedelta(days=7))
    elif re.search(r"\b(?:akhir\s+pekan|weekend|wknd)\s+ini\b", message, re.IGNORECASE):
        days_to_sat = (5 - ref.weekday()) if ref.weekday() <= 5 else 0
        entities["dateHint"] = _format_jakarta_date(ref + timedelta(days=days_to_sat))
    elif re.search(r"\blusa\b", message, re.IGNORECASE):
        entities["dateHint"] = _format_jakarta_date(ref + timedelta(days=2))
    elif re.search(
        r"\b(?:besok|bsk|bsok|besk)(?:\s+(?:pagi|pgi|siang|sng|sore|sre|malam|mlm|malem))?\b",
        message,
        re.IGNORECASE,
    ):
        entities["dateHint"] = _format_jakarta_date(ref + timedelta(days=1))
    elif re.search(
        r"\bhari ini\b|\bpagi ini\b|\bsiang ini\b|\bsore ini\b|\bmalam ini\b|\bmalem ini\b"
        r"|\bsekarang\b|\bskrg\b|\bnanti malam\b|\bnanti malem\b|\bntar malem\b|\bntar malam\b"
        r"|\bnanti sore\b|\bntar sore\b|\bnanti\b|\bntar\b",
        message,
        re.IGNORECASE,
    ):
        entities["dateHint"] = _format_jakarta_date(ref)

    # Rentang waktu atau jam tunggal (timeHint)
    colon_range = _COLON_RANGE_RE.search(message)
    word_range = _WORD_RANGE_RE.search(message)
    if colon_range:
        h1, m1 = int(colon_range.group(1)), int(colon_range.group(2))
        h2, m2 = int(colon_range.group(3)), int(colon_range.group(4))
        entities["timeHint"] = f"{h1:02d}:{m1:02d}-{h2:02d}:{m2:02d}"
    elif word_range:
        p2 = (word_range.group(6) or "").lower()
        p1 = (word_range.group(3) or ("" if p2 == "wib" else p2)).lower()
        h1 = _resolve_hour_with_period(int(word_range.group(1)), p1)
        m1 = int(word_range.group(2) or 0)
        h2 = _resolve_hour_with_period(int(word_range.group(4)), "" if p2 == "wib" else p2)
        m2 = int(word_range.group(5) or 0)
        if 0 <= h1 <= 23 and 0 <= h2 <= 23:
            entities["timeHint"] = f"{h1:02d}:{m1:02d}-{h2:02d}:{m2:02d}"
    else:
        colon_time = _TIME_COLON_RE.search(message)
        if colon_time:
            hour = int(colon_time.group(1))
            minute = int(colon_time.group(2))
            entities["timeHint"] = f"{hour:02d}:{minute:02d}"
        else:
            word_time = _TIME_WORD_RE.search(message)
            if word_time:
                hour = _resolve_hour_with_period(int(word_time.group(1)), word_time.group(2) or "")
                if 0 <= hour <= 23:
                    entities["timeHint"] = f"{hour:02d}:00"

    return entities


# Token ter-stem/ternormalisasi yang menjadi jangkar domain Lasdo Family Futsal
# (hindari kata generik seperti "harga", "rusak", "jadwal", "bayar", "ramai", "bersih" agar OOD tidak mudah lolos)
DOMAIN_ANCHOR_TOKENS = frozenset({
    "lapang", "futsal", "serbaguna", "gedung", "aula", "lasdo",
    "booking", "reservasi", "sewa", "slot", "qris", "reschedule",
    "turnamen", "sparing", "shower", "musholla", "kantin", "parkir",
    "rompi", "wasit", "rumput", "sintetis", "tribun", "gawang", "jaring",
    "toilet", "kamar", "loker", "sepatu", "tarif", "lunas", "dp",
    "admin", "main", "shareloc", "venue", "patok", "fasilitas",
    "operasional", "member", "pricelist", "kasir", "bentrok",
    "panggung", "sound", "ewallet", "mbanking",
})


_STRICT_COMPOUND_OOD_PHRASES = (
    "lapangan kerja", "lapangan pekerjaan", "lowongan kerja", "teknik sipil",
    "jadwal bola", "siaran langsung", "liga inggris", "liga champions", "timnas indonesia", "timnas u23",
    "tiket kereta", "tiket pesawat", "tiket bus", "kereta api", "penerbangan", "garuda", "lion air",
    "jadwal dokter", "jadwal praktek", "jadwal rilis", "jadwal wawancara", "jadwal ujian",
    "membatalkan pesanan makanan", "membatalkan langganan", "grabfood", "gofood", "tokopedia",
    "shopee paylater", "komplain paket", "paket jne", "ongkos kirim", "servis ac mobil",
    "ramai pengunjung", "batas transfer harian", "antar bank", "bi fast",
)

_DOMAIN_ANCHOR_RAW_KEYWORDS = (
    "futsal", "lapangan", "lpangan", "lapangn", "lpngn", "lpgn", "gedung serbaguna",
    "lasdo", "booking", "boking", "bokng", "reservasi", "sewa", "nyewa", "nywa",
    "slot", "qris", "reschedule", "resedul", "turnamen", "sparing", "shower",
    "musholla", "mushola", "kantin", "parkir", "rompi", "wasit", "rumput",
    "sintetis", "tribun", "gawang", "toilet", "kamar mandi",
)

_STRICT_OOD_KEYWORDS = (
    "siapa presiden", "presiden", "resep", "koding", "coding", "javascript", "python",
    "matematika", "fisika", "rumus", "luas permukaan", "sejarah", "majapahit",
    "hasil dari", "dikali", "dibagi", "ditambah", "dikurangi",
    "perkalian", "pembagian", "politik", "pemilu", "ibu kota", "rektor", "universitas",
    "terjemahkan", "translate", "novel", "cerita lucu", "film", "netflix", "anime", "one piece",
    "curhat", "sedih", "puisi", "dongeng", "lagu", "artis", "piala dunia",
    "saham", "ihsg", "bbca", "crypto", "kripto", "bitcoin", "btc", "ethereum", "solana",
    "reksadana", "harga emas", "emas antam", "forex", "trading",
    "kulkas", "mesin cuci", "televisi", "tv lcd", "tv led", "iphone", "xiaomi", "samsung",
    "laptop", "windows 11", "printer", "dispenser", "charger", "kompor", "pompa air",
    "memperbaiki", "membetulkan", "whatsapp yang tidak bisa",
    "cuaca", "prakiraan cuaca", "bmkg", "hujan deras", "hujan lebat", "diprediksi hujan",
    "suhu udara", "derajat celcius",
    "soto ayam", "rendang", "seblak", "rumah makan", "restoran",
    "servis motor", "servis mobil", "bengkel", "oli gardan", "honda vario", "motor beat", "kredit motor", "stnk",
    "dokter", "puskesmas", "rumah sakit", "apotek", "obat", "batuk", "demam", "sakit gigi", "bpjs",
    "tagihan listrik", "pln", "pajak kendaraan", "hotel", "kolam renang", "wisata pantai",
    "jalan tol", "pasar tanah abang", "toko bunga", "gramedia", "beras medium", "spotify",
    "wawancara kerja", "rekening bank bca",
)


def is_explicitly_out_of_context(text: str) -> bool:
    """
    Guardrail topik OOD di level API (selaras dengan lapisan kedua di Node aiService.js).
    Menolak topik eksplisit di luar Lasdo serta frasa majemuk peminjam kata domain.
    """
    if not text or not isinstance(text, str):
        return False
    q = text.lower()
    if any(ph in q for ph in _STRICT_COMPOUND_OOD_PHRASES):
        return True
    if any(kw in q for kw in _DOMAIN_ANCHOR_RAW_KEYWORDS):
        return False
    return any(kw in q for kw in _STRICT_OOD_KEYWORDS)


def has_domain_evidence(preprocessed_text: str, entities: Dict[str, str] | None = None) -> bool:
    """Mengembalikan True bila terdapat bukti domain Lasdo (anchor token atau bookingCode/courtHint)."""
    if entities and any(k in entities for k in ("bookingCode", "courtHint")):
        return True
    if not preprocessed_text:
        return False
    tokens = set(t for t in preprocessed_text.split(" ") if t)
    return bool(tokens & DOMAIN_ANCHOR_TOKENS)


def determine_route(
    intent: str,
    confidence: float,
    t_low: float,
    t_high: float,
    per_intent_thresholds: Dict[str, Dict[str, float]] | None = None,
) -> str:
    """
    Keputusan routing berbasis intent & confidence (mendukung ambang per intent):
    - intent == 'lainnya' atau confidence < eff_t_low -> 'fallback'
    - eff_t_low <= confidence < eff_t_high -> 'clarification'
    - confidence >= eff_t_high -> 'faq' atau 'action'
    """
    eff_low = t_low
    eff_high = t_high
    if per_intent_thresholds and intent in per_intent_thresholds:
        eff_low = float(per_intent_thresholds[intent].get("t_low", t_low))
        eff_high = float(per_intent_thresholds[intent].get("t_high", t_high))

    if intent == "lainnya" or confidence < eff_low:
        return "fallback"
    if confidence < eff_high:
        return "clarification"
    if intent in FAQ_INTENTS:
        return "faq"
    if intent in ACTION_INTENTS:
        return "action"
    return "fallback"


def get_word_vocab(vectorizer: Any) -> Dict[str, Any]:
    if hasattr(vectorizer, "transformer_list"):
        word_vec = dict(vectorizer.transformer_list).get("word") or vectorizer.transformer_list[0][1]
        return word_vec.vocabulary_
    return vectorizer.vocabulary_


def route_with_guardrails(
    preprocessed: str,
    entities: Dict[str, str],
    word_vocab: Dict[str, Any],
    top_intent: str,
    top_confidence: float,
    lainnya_prob: float,
    t_low: float,
    t_high: float,
    per_intent_thresholds: Dict[str, Dict[str, Any]] | None = None,
    t_strict_no_anchor: float = 0.75,
    raw_message: str = "",
) -> Tuple[str, float, str, bool, bool]:
    """
    Routing terpadu dengan 3 guardrail level API:
    1) Guardrail topik OOD eksplisit (selaras Node aiService.js).
    2) Minimal ada 1 kata di vocabulary TF-IDF 'word' (guardrail gibberish/OOD total).
    3) Route faq/action/clarification (selain 'sapaan') wajib punya bukti domain Lasdo
       (has_domain_evidence) atau confidence >= t_strict_no_anchor; jika tidak, turunkan ke fallback/clarification.
    Returns: (final_intent, final_confidence, route, low_confidence, has_domain_anchor)
    """
    if raw_message and is_explicitly_out_of_context(raw_message):
        return "lainnya", round(float(max(lainnya_prob, 0.5)), 4) if lainnya_prob == 0 else round(float(lainnya_prob), 4), "fallback", True, False

    tokens = [t for t in preprocessed.split(" ") if t]
    has_known = any(t in word_vocab for t in tokens)
    if not preprocessed or not has_known:
        return "lainnya", round(float(lainnya_prob), 4), "fallback", True, False

    eff_intent = top_intent
    eff_conf = float(top_confidence)
    domain_ok = has_domain_evidence(preprocessed, entities)

    route = determine_route(
        eff_intent, eff_conf, t_low, t_high, per_intent_thresholds=per_intent_thresholds
    )

    if route in ("faq", "action", "clarification") and eff_intent != "sapaan" and not domain_ok:
        if eff_conf < t_strict_no_anchor:
            if eff_conf < max(t_high + 0.15, t_strict_no_anchor - 0.10):
                return "lainnya", round(eff_conf, 4), "fallback", True, False
            return eff_intent, round(eff_conf, 4), "clarification", True, False

    eff_high = (
        float(per_intent_thresholds[eff_intent].get("t_high", t_high))
        if per_intent_thresholds and eff_intent in per_intent_thresholds
        else t_high
    )
    low_conf = eff_conf < eff_high or route in ("fallback", "clarification")
    return eff_intent, round(eff_conf, 4), route, low_conf, domain_ok
