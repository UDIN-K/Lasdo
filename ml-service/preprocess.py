"""
Consistent Indonesian NLP preprocessing, entity extraction, and routing logic
for the Lasdo Family Futsal intent classification pipeline and FastAPI service.
"""

from __future__ import annotations

import re
from datetime import datetime, timedelta
from typing import Dict, List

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
    "bisa", "dapat", "boleh", "sudah", "ada",
    "batal", "ubah", "ganti", "pindah", "geser", "undur", "maju", "reschedule",
    "pesan", "booking", "sewa", "cek", "status", "lunas", "bayar", "transfer", "qris",
    "harga", "tarif", "biaya", "diskon", "dp", "jadwal", "slot", "kosong", "tersedia",
    "penuh", "ramai", "sepi", "padat", "buka", "tutup", "jam", "alamat", "lokasi",
    "rute", "patokan", "fasilitas", "aturan", "sepatu", "rokok",
    "halo", "hai", "selamat", "pagi", "siang", "sore", "malam", "permisi",
    "assalamualaikum", "punten", "komplain", "keluhan", "rusak", "kotor", "mati", "kecewa",
    "__booking_code__", "__phone_number__", "__time__", "__date__",
})

# Stopword selektif (hanya partikel/kata sambung/pronoun pengisi yang netral)
SELECTIVE_STOPWORDS = frozenset({
    "yang", "dan", "di", "ke", "dari", "pada", "untuk", "buat", "dengan", "sama",
    "atau", "ini", "itu", "tersebut", "saya", "aku", "kami", "kita", "kamu", "dia",
    "mereka", "ya", "yah", "dong", "nih", "sih", "kok", "deh", "kan", "lah", "pun",
    "aja", "saja", "kalau", "kalo", "jika", "bila", "apabila", "soalnya", "tentang",
    "mengenai", "seputar", "adalah", "ialah", "yaitu", "seperti", "kayak", "dalam",
    "nya", "kah", "tuh", "nih", "yak", "yha",
}) - PROTECTED_WORDS

SLANG_MAP: Dict[str, str] = {
    "brp": "berapa",
    "brpa": "berapa",
    "bsk": "besok",
    "mlm": "malam",
    "malem": "malam",
    "dmn": "dimana",
    "dmna": "dimana",
    "gmn": "bagaimana",
    "gmna": "bagaimana",
    "gimana": "bagaimana",
    "udh": "sudah",
    "udah": "sudah",
    "sdh": "sudah",
    "blm": "belum",
    "blum": "belum",
    "yg": "yang",
    "jg": "juga",
    "bgt": "banget",
    "gak": "tidak",
    "ga": "tidak",
    "gk": "tidak",
    "tdk": "tidak",
    "nggak": "tidak",
    "enggak": "tidak",
    "ndak": "tidak",
    "boking": "booking",
    "bookingin": "booking",
    "bookingkan": "booking",
    "bookingan": "booking",
    "futsl": "futsal",
    "hargaa": "harga",
    "jadwl": "jadwal",
    "qrisnya": "qris",
    "resedul": "reschedule",
    "batalin": "batal",
    "batalkan": "batal",
    "cancel": "batal",
    "dicancel": "batal",
    "cekin": "cek",
    "dicek": "cek",
    "perjam": "per jam",
    "tgl": "tanggal",
    "no": "nomor",
    "wa": "whatsapp",
    "hp": "handphone",
    "min": "admin",
    "kak": "kakak",
    "bang": "abang",
    "gan": "juragan",
    "bro": "saudara",
    "pake": "pakai",
    "dipake": "pakai",
    "rame": "ramai",
    "nyimpen": "simpan",
    "bikin": "buat",
    "nanya": "tanya",
    "bayarnya": "bayar",
    "m-banking": "mbanking",
    "e-wallet": "ewallet",
    "skrg": "sekarang",
    "hr": "hari",
    "tp": "tapi",
    "krn": "karena",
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
    r"\b(?:jam|pukul)\s+(\d{1,2})(?:\s*(pagi|siang|sore|malam|wib))?\b",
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
    """Case folding, entity masking, normalisasi frasa tanya, pembersihan karakter, dan slang mapping."""
    if not text or not isinstance(text, str):
        return ""

    clean = text.lower()
    # Masking entitas terstruktur sebelum tanda baca dihapus
    clean = _BOOKING_CODE_RE.sub(" __booking_code__ ", clean)
    clean = _PHONE_RE.sub(" __phone_number__ ", clean)
    clean = _ISO_DATE_RE.sub(" __date__ ", clean)
    clean = _TIME_COLON_RE.sub(" __time__ ", clean)
    # Pertahankan kata "jam"/"pukul" sambil memasking angka jam konkret
    clean = re.sub(r"\b(jam|pukul)\s+\d{1,2}\b", r"\1 __time__", clean)
    # Normalisasi frasa & singkatan tanggal sebelum named-date masking
    clean = re.sub(r"\btgl\b", "tanggal", clean)
    clean = re.sub(r"\bdi\s+mana\b", "dimana", clean)
    clean = re.sub(r"\bm-banking\b", "mbanking", clean)
    clean = re.sub(r"\be-wallet\b", "ewallet", clean)
    # Masking tanggal bergaya "tanggal 20" / "tgl 20" / "15 desember" setelah jam ditangani
    clean = _NAMED_DATE_RE.sub(" __date__ ", clean)

    # Hapus karakter selain huruf, angka, spasi, underscore (untuk placeholder)
    clean = re.sub(r"[^a-z0-9_\s]", " ", clean)
    clean = re.sub(r"\s+", " ", clean).strip()
    if not clean:
        return ""

    # Slang mapping (beberapa entri bisa terpecah menjadi 2 token seperti "per jam")
    expanded_tokens: List[str] = []
    for tok in clean.split(" "):
        if not tok:
            continue
        mapped = SLANG_MAP.get(tok, tok)
        expanded_tokens.extend(mapped.split(" "))

    # Normalisasi ulang bila slang menghasilkan frasa "tanggal" / "dimana"
    return " ".join(expanded_tokens)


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


def extract_entities(message: str, now: datetime | None = None) -> Dict[str, str]:
    """Ekstraksi entitas berbasis regex: bookingCode, phoneNumber, dateHint, timeHint."""
    entities: Dict[str, str] = {}
    if not message or not isinstance(message, str):
        return entities

    ref = now or datetime.now()

    booking_match = _BOOKING_CODE_RE.search(message)
    if booking_match:
        entities["bookingCode"] = booking_match.group(1).upper()

    phone_match = _PHONE_RE.search(message)
    if phone_match:
        cleaned_phone = re.sub(r"[\s-]", "", phone_match.group(0))
        if 9 <= len(cleaned_phone) <= 15:
            entities["phoneNumber"] = cleaned_phone

    iso_match = _ISO_DATE_RE.search(message)
    if iso_match:
        entities["dateHint"] = iso_match.group(1)
    elif re.search(r"\blusa\b", message, re.IGNORECASE):
        entities["dateHint"] = (ref + timedelta(days=2)).strftime("%Y-%m-%d")
    elif re.search(r"\bbesok\b|\bbsk\b", message, re.IGNORECASE):
        entities["dateHint"] = (ref + timedelta(days=1)).strftime("%Y-%m-%d")
    elif re.search(
        r"\bhari ini\b|\bpagi ini\b|\bsiang ini\b|\bsore ini\b|\bmalam ini\b|\bsekarang\b|\bnanti malam\b|\bnanti sore\b|\bnanti\b",
        message,
        re.IGNORECASE,
    ):
        entities["dateHint"] = ref.strftime("%Y-%m-%d")

    colon_time = _TIME_COLON_RE.search(message)
    if colon_time:
        hour = int(colon_time.group(1))
        minute = int(colon_time.group(2))
        entities["timeHint"] = f"{hour:02d}:{minute:02d}"
    else:
        word_time = _TIME_WORD_RE.search(message)
        if word_time:
            hour = int(word_time.group(1))
            period = (word_time.group(2) or "").lower()
            if period in ("sore", "malam") and 1 <= hour <= 11:
                hour += 12
            elif period == "siang" and 1 <= hour <= 4:
                hour += 12
            elif not period and 1 <= hour <= 5:
                # Asumsi konteks futsal 06:00-24:00: jam 1..5 kemungkinan 13..17
                hour += 12
            if 0 <= hour <= 23:
                entities["timeHint"] = f"{hour:02d}:00"

    return entities


def determine_route(
    intent: str,
    confidence: float,
    t_low: float,
    t_high: float,
) -> str:
    """
    Keputusan routing berbasis intent & confidence:
    - intent == 'lainnya' atau confidence < t_low -> 'fallback'
    - t_low <= confidence < t_high -> 'clarification'
    - confidence >= t_high -> 'faq' atau 'action'
    """
    if intent == "lainnya" or confidence < t_low:
        return "fallback"
    if confidence < t_high:
        return "clarification"
    if intent in FAQ_INTENTS:
        return "faq"
    if intent in ACTION_INTENTS:
        return "action"
    return "fallback"
