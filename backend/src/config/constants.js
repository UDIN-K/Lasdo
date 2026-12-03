module.exports = {
  OPERATIONAL_HOURS: {
    START: 6,
    END: 24,
    MIN_SLOT: 6,
    MAX_SLOT: 23,
  },
  DEFAULT_PRICING: {
    futsal_day: 100000,
    futsal_night_weekend: 150000,
    serbaguna: 300000,
  },
  BOOKING_STATUSES: [
    'Menunggu Konfirmasi',
    'Dikonfirmasi',
    'Selesai',
    'Dibatalkan',
  ],
  PAYMENT_STATUSES: ['Belum Bayar', 'Lunas'],
  PAYMENT_METHODS: ['QRIS', 'Transfer Bank'],
  SERVICE_TYPES: ['futsal', 'serbaguna'],
  BANK_TRANSFER_INFO: {
    bankName: 'BCA',
    accountNumber: '5420881920',
    virtualAccount: '8808202611001509',
    accountHolder: 'Lasdo Family Futsal',
  },
  BUSINESS_INFO: {
    name: 'Lasdo Family Futsal',
    tagline: 'Penyewaan Lapangan Futsal Indoor & Gedung Serbaguna',
    owner: 'Christino Hirasdo Wiryawan',
    team: 'A26-CS150 — Capstone Asah 2026',
    address: 'Jl. Lapangan Futsal No. 15, Area Olahraga & Komunitas',
    phone: '0812-3456-7890',
    qrisNmid: 'ID102026110015099',
    operationalText: '06:00 - 24:00 WIB Setiap Hari',
  },
};
