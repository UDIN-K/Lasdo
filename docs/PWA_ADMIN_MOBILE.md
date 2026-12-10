# Lasdo Family Futsal — Shared PWA & Admin Mobile Documentation

## 1. PWA Architecture
LASDO uses a single shared Progressive Web App (PWA) foundation at scope `/` that supports both **Customer** (`/`, `/pesan`, `/qris`, `/fasilitas`, `/bantuan`, `/masuk`, `/dashboard`) and **Admin** (`/admin` desktop and `/admin/m` mobile-first).

Role separation is enforced by React Router routes and backend JWT/Appwrite authentication rather than separate manifests or competing Service Workers.

## 2. PWA Dependencies
- **No additional npm dependencies** were added. The PWA uses standard browser APIs (`manifest.webmanifest`, `navigator.serviceWorker`, `beforeinstallprompt`, `navigator.onLine`) integrated with the existing **Vite 8 + React 19 + Tailwind CSS v4** stack.

## 3. Manifest Configuration
File: `frontend/public/manifest.webmanifest` (linked in `frontend/index.html`)
- `name`: `Lasdo Family Futsal — Arena & Pengelola`
- `short_name`: `Lasdo Futsal`
- `start_url`: `/`
- `scope`: `/`
- `display`: `standalone`
- `theme_color`: `#006115`
- `background_color`: `#ffffff`
- `icons`:
  - `/icons/icon-192.png` (`192x192`, `any`)
  - `/icons/icon-512.png` (`512x512`, `any`)
  - `/icons/icon-maskable-512.png` (`512x512`, `maskable`)
  - `/icons/apple-touch-icon.png` (Apple touch icon in `index.html`)

## 4. Service Worker Implementation
File: `frontend/public/sw.js`
Registration & lifecycle helpers: `frontend/src/utils/pwa.js` (called from `frontend/src/main.jsx`).
- Registers at scope `/` in production builds (`import.meta.env.PROD`).
- Checks for updates when the app becomes visible (`visibilitychange`).
- Supports `SKIP_WAITING` and `CLEAR_PRIVATE_CACHE` messages.

## 5. Caching Strategy
- **Public static assets** (`/assets/*`, `/icons/*`, `/images/*`, `/manifest.webmanifest`, `/offline.html`): **Stale-While-Revalidate** in `lasdo-static-v1`.
- **Navigation requests** (`req.mode === 'navigate'`): **Network-First** with fallback to `/offline.html` when offline.
- **API & authenticated requests**: **Never cached** (`/api/*`, `/health`, cross-origin requests, non-`GET` requests, and any request with an `Authorization` header bypass the Service Worker cache).

## 6. Security Considerations
- Admin JWT (`lasdo_admin_token`) and Customer JWT (`lasdo_customer_token`) are never stored in Service Worker caches.
- Protected Admin API responses (`/api/admin/*`) and Customer profile responses (`/api/auth/me`) are never cached publicly.
- On logout (Customer in `Navbar.jsx`, Admin in `AdminPortal.jsx` and `MobileAdmin.jsx`), `clearPrivatePwaCache()` notifies the Service Worker to clear any non-static runtime caches while preserving public static assets.

## 7. Offline Limitations
When offline (`!navigator.onLine` or network failure):
- Navigating to an uncached/network route displays `/offline.html`.
- `/admin/m` displays an offline banner and disables mutating actions (confirming, marking paid, cancelling bookings, updating pricing, classifying intent) to prevent false success states.
- Live schedule checks, new bookings, QRIS payment verification, and Admin data updates require an active internet connection.

## 8. How to Run
From the repository root (`c:\xampp\htdocs\Lasdo`):
```bash
npm install
# Development (Express + Vite HMR)
npm run dev
# Production (serves built frontend/dist via Express on port 5000)
npm run build
npm start
```

## 9. How to Build
```bash
npm run build
```
Outputs production assets to `frontend/dist/`.

## 10. How to Run Tests
```bash
# Backend unit & Joi validation tests
node --test backend/tests/otpService.test.js
node backend/test/joi-validation.test.js
node backend/test/joi-e2e.test.js

# Frontend booking helper tests
node frontend/src/utils/bookingHelpers.test.mjs

# Full backend integration tests (requires APPWRITE_API_KEY in .env)
npm test
```

## 11. How to Install the PWA
1. Build and serve over HTTPS (or `http://localhost:5000` for local testing).
2. **Android Chrome / Edge**: Open menu (`⋮`) → **Install app** / **Pasang aplikasi**, or tap the install icon in the `/admin/m` header when `beforeinstallprompt` fires.
3. **iOS Safari**: Tap **Share** → **Add to Home Screen** (**Tambah ke Layar Utama**).

## 12. How to Test Customer and Admin
- **Customer**: Visit `/` (or `/pesan`, `/qris`, `/fasilitas`, `/bantuan`, `/masuk`, `/dashboard`).
- **Admin Desktop**: Visit `/admin`.
- **Admin Mobile**: Visit `/admin/m` (includes `Hari ini` schedule board, `Pesanan` list & `BookingSheet` actions, `Prediksi` + Intent Classification, `Analitik`, and `Tarif`).

## 13. Deployment Requirements
- Serve over **HTTPS** in production (required for Service Worker registration and PWA installation).
- Set `APPWRITE_API_KEY`, `JWT_SECRET`, `ADMIN_USERNAME`, and `ADMIN_PASSWORD` in environment variables (do not use default credentials in production).
- Configure `VITE_API_URL` at build time if the API is hosted on a separate origin.

## 14. Known Limitations
- Full Appwrite-backed integration tests (`backend/tests/api.test.js`) and live booking/analytics DB queries require `APPWRITE_API_KEY` to be configured.
- Browser-level Service Worker installation (`beforeinstallprompt`), offline mode simulation, and responsive viewport rendering should be verified in a live Chrome/HTTPS environment.
