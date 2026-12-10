# Lasdo Admin Mobile (PWA)

Admin mobile-first yang memakai backend dan `services/api.js` yang sudah ada.
Rute: `/admin/m`. Tidak ada dependensi baru.

## Pasang ke repo
Salin isi folder `frontend/` ke `frontend/` di repo Lasdo (menambah file, tidak menimpa),
lalu terapkan patch dari root repo:

    git apply patches/01-app-route.patch      # menambah rute /admin/m di App.jsx
    git apply patches/02-schema-status.patch  # memperbaiki skema status di backend (lihat bawah)

Jika patch gagal karena akhir baris Windows (CRLF): `git apply --ignore-whitespace ...`

## File baru
- `src/mobile-admin/` : MobileAdmin.jsx (shell, login), Screens.jsx, BookingSheet.jsx, ui.jsx
- `public/manifest-admin.webmanifest`, `public/sw-admin.js`, `public/icons/*`

## PERLU DIPUTUSKAN TIM: skema status backend tidak sinkron
`backend/src/schemas/index.js` (Joi) hanya menerima: Menunggu Pembayaran, Terjadwal, Selesai,
Dibatalkan, Dibatalkan Sistem. Sedangkan service, DB, UI web, dan tes e2e memakai:
Menunggu Konfirmasi, Dikonfirmasi, Selesai, Dibatalkan.
Akibatnya PATCH ke 'Dikonfirmasi' / 'Menunggu Konfirmasi' ditolak 422, dan "Tandai lunas" pada
pesanan yang masih Menunggu Konfirmasi juga gagal (backend mewajibkan booking_status di tiap PATCH).
`02-schema-status.patch` menyamakan skema dengan service. Kalau tim memang sedang pindah ke
status baru (Terjadwal dst.), ubah `constants.js` dan service-nya, bukan patch ini.

## Cek sebelum dipakai di ponsel
1. `npm run build` lalu buka `https://<domain>/admin/m` di ponsel (HTTPS wajib untuk PWA).
2. Android Chrome: menu ⋮ > Pasang aplikasi. iOS Safari: Bagikan > Tambah ke Layar Utama.
3. Uji: login, tandai lunas, konfirmasi, batalkan, ubah tarif.
4. Service worker hanya aktif pada build production, bukan `npm run dev`.
5. Ganti ADMIN_PASSWORD dan JWT_SECRET di environment deployment (nilai default ada di repo publik).
