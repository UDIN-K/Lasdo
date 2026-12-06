import React, { useState, useEffect, useCallback, useRef } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import HeroSection from './components/HeroSection';
import PackageStripSection from './components/PackageStripSection';
import ScheduleSection from './components/ScheduleSection';
import QrisLookupSection from './components/QrisLookupSection';
import FacilitiesSection from './components/FacilitiesSection';
import RecentBookingsSection from './components/RecentBookingsSection';
import HelpCenterPage from './pages/HelpCenterPage';
import LoginPage from './pages/LoginPage';
import OAuthSuccessPage from './pages/OAuthSuccessPage';
import OAuthFailurePage from './pages/OAuthFailurePage';
import DashboardPage from './pages/DashboardPage';
import ChatbotWidget from './components/ChatbotWidget';
import Footer from './components/Footer';
import AdminPortal from './pages/AdminPortal';
import { fetchSchedule } from './services/api';
import FirstLoadHourglass from './components/FirstLoadHourglass';

function getTodayDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Ingat posisi scroll per route supaya ganti tab di bottom nav terasa
// seperti tukar konten, bukan pindah halaman (tidak lompat ke atas).
function RouteScrollMemory() {
  const { pathname } = useLocation();
  const memory = useRef({});

  useEffect(() => {
    const y = memory.current[pathname] || 0;
    window.scrollTo(0, y);
    const onScroll = () => {
      memory.current[pathname] = window.scrollY;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [pathname]);

  return null;
}

// Destinasi utama pelanggan yang tampil sebagai tab di dalam satu shell:
// semua view selalu ter-mount, yang non-aktif disembunyikan, jadi state
// (form, scroll, filter) tidak hilang saat ganti tab — tidak remount.
const CUSTOMER_VIEW_PATHS = ['/', '/pesan', '/qris', '/fasilitas', '/bantuan'];

function CustomerShell({
  selectedDate,
  onDateChange,
  serviceType,
  onServiceChange,
  scheduleData,
  isLoadingSchedule,
  scheduleError,
  onReloadSchedule,
  qrisPrefillCode,
  onBookingSuccess,
  goTo,
}) {
  const { pathname } = useLocation();
  const activePath = CUSTOMER_VIEW_PATHS.includes(pathname) ? pathname : '/';

  return (
    <div className="min-h-screen bg-white text-[#1a2029] flex flex-col font-sans pb-[68px] md:pb-0">
      <Navbar />

      <main className="flex-1">
        <div hidden={activePath !== '/'}>
          <HeroSection
            selectedDate={selectedDate}
            onDateChange={onDateChange}
            serviceType={serviceType}
            onServiceChange={onServiceChange}
            scheduleData={scheduleData}
            isLoadingSchedule={isLoadingSchedule}
            scheduleError={scheduleError}
            onReloadSchedule={onReloadSchedule}
          />
          <RecentBookingsSection />
          <PackageStripSection />
        </div>

        <div hidden={activePath !== '/pesan'}>
          <ScheduleSection
            scheduleData={scheduleData}
            isLoadingSchedule={isLoadingSchedule}
            scheduleError={scheduleError}
            onReloadSchedule={onReloadSchedule}
            onBookingSuccess={onBookingSuccess}
          />
        </div>

        <div hidden={activePath !== '/qris'}>
          <QrisLookupSection prefillCode={qrisPrefillCode} />
        </div>

        <div hidden={activePath !== '/fasilitas'}>
          <FacilitiesSection />
        </div>

        <div hidden={activePath !== '/bantuan'}>
          <HelpCenterPage />
        </div>
      </main>

      <ChatbotWidget />
      <Footer onSwitchToAdmin={() => goTo('/admin')} />
    </div>
  );
}

export default function App() {
  const [qrisPrefillCode, setQrisPrefillCode] = useState('LFF-2611-001');

  const [selectedDate, setSelectedDate] = useState(getTodayDateString);
  const [serviceType, setServiceType] = useState('futsal');
  const [scheduleData, setScheduleData] = useState(null);
  const [isLoadingSchedule, setIsLoadingSchedule] = useState(false);
  const [scheduleError, setScheduleError] = useState(null);
  // Overlay jam pasir hanya untuk pemuatan data awal halaman ini.
  const [firstLoadDone, setFirstLoadDone] = useState(false);

  const loadSchedule = useCallback(async (dateToLoad) => {
    setIsLoadingSchedule(true);
    setScheduleError(null);
    try {
      const data = await fetchSchedule(dateToLoad);
      setScheduleData(data);
    } catch (err) {
      setScheduleError(err.message || 'Gagal memuat jadwal.');
    } finally {
      setIsLoadingSchedule(false);
    }
  }, []);

  useEffect(() => {
    loadSchedule(selectedDate);
  }, [selectedDate, loadSchedule]);

  // Overlay jam pasir berhenti begitu pemuatan awal selesai (sukses/gagal).
  useEffect(() => {
    if (!isLoadingSchedule && (scheduleData || scheduleError)) {
      setFirstLoadDone(true);
    }
  }, [isLoadingSchedule, scheduleData, scheduleError]);

  const handleBookingSuccess = (bookingCode) => {
    setQrisPrefillCode(bookingCode);
  };

  // Navigate via window.location (full reload, reliable across routes)
  const goTo = (path) => {
    window.location.href = path;
  };

  return (
    <BrowserRouter>
      <RouteScrollMemory />

      {/* Animasi jam pasir saat data pertama diunduh (full page load) */}
      <FirstLoadHourglass isDone={firstLoadDone} />

      <Routes>
        <Route
          path="*"
          element={
            <CustomerShell
              selectedDate={selectedDate}
              onDateChange={setSelectedDate}
              serviceType={serviceType}
              onServiceChange={setServiceType}
              scheduleData={scheduleData}
              isLoadingSchedule={isLoadingSchedule}
              scheduleError={scheduleError}
              onReloadSchedule={loadSchedule}
              qrisPrefillCode={qrisPrefillCode}
              onBookingSuccess={handleBookingSuccess}
              goTo={goTo}
            />
          }
        />
        <Route
          path="/masuk"
          element={
            <div className="min-h-screen flex flex-col font-sans">
              <LoginPage />
            </div>
          }
        />
        <Route
          path="/auth/success"
          element={
            <div className="min-h-screen flex flex-col font-sans">
              <OAuthSuccessPage />
            </div>
          }
        />
        <Route
          path="/auth/failure"
          element={
            <div className="min-h-screen flex flex-col font-sans">
              <OAuthFailurePage />
            </div>
          }
        />
        <Route
          path="/dashboard"
          element={
            <div className="min-h-screen flex flex-col font-sans">
              <DashboardPage />
            </div>
          }
        />
        <Route
          path="/admin"
          element={
            <div className="min-h-screen bg-[#fafaf8] text-[#1a2029] flex flex-col font-sans">
              <Navbar />
              <main className="flex-1">
                <AdminPortal
                  onBackToCustomer={() => goTo('/')}
                />
              </main>
              <Footer onSwitchToAdmin={() => goTo('/admin')} />
            </div>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}