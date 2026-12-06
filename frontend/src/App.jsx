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

export default function App() {
  const [qrisPrefillCode, setQrisPrefillCode] = useState('LFF-2611-001');

  const [selectedDate, setSelectedDate] = useState(getTodayDateString);
  const [serviceType, setServiceType] = useState('futsal');
  const [scheduleData, setScheduleData] = useState(null);
  const [isLoadingSchedule, setIsLoadingSchedule] = useState(false);
  const [scheduleError, setScheduleError] = useState(null);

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
      <Routes>
        <Route
          path="/"
          element={
            <div className="min-h-screen bg-white text-[#1a2029] flex flex-col font-sans pb-[68px] md:pb-0">
              <Navbar />
              <main className="flex-1">
                <HeroSection
                  selectedDate={selectedDate}
                  onDateChange={setSelectedDate}
                  serviceType={serviceType}
                  onServiceChange={setServiceType}
                  scheduleData={scheduleData}
                  isLoadingSchedule={isLoadingSchedule}
                  scheduleError={scheduleError}
                  onReloadSchedule={loadSchedule}
                />
                <RecentBookingsSection />
                <PackageStripSection />
              </main>
              <ChatbotWidget />
              <Footer onSwitchToAdmin={() => goTo('/admin')} />
            </div>
          }
        />
        <Route
          path="/pesan"
          element={
            <div className="min-h-screen bg-white text-[#1a2029] flex flex-col font-sans pb-[68px] md:pb-0">
              <Navbar />
              <main className="flex-1">
                <ScheduleSection
                  scheduleData={scheduleData}
                  isLoadingSchedule={isLoadingSchedule}
                  scheduleError={scheduleError}
                  onReloadSchedule={loadSchedule}
                  onBookingSuccess={handleBookingSuccess}
                />
              </main>
              <ChatbotWidget />
              <Footer onSwitchToAdmin={() => goTo('/admin')} />
            </div>
          }
        />
        <Route
          path="/qris"
          element={
            <div className="min-h-screen bg-white text-[#1a2029] flex flex-col font-sans pb-[68px] md:pb-0">
              <Navbar />
              <main className="flex-1">
                <QrisLookupSection prefillCode={qrisPrefillCode} />
              </main>
              <ChatbotWidget />
              <Footer onSwitchToAdmin={() => goTo('/admin')} />
            </div>
          }
        />
        <Route
          path="/fasilitas"
          element={
            <div className="min-h-screen bg-white text-[#1a2029] flex flex-col font-sans pb-[68px] md:pb-0">
              <Navbar />
              <main className="flex-1">
                <FacilitiesSection />
              </main>
              <ChatbotWidget />
              <Footer onSwitchToAdmin={() => goTo('/admin')} />
            </div>
          }
        />
        <Route
          path="/bantuan"
          element={
            <div className="min-h-screen bg-white text-[#1a2029] flex flex-col font-sans pb-[68px] md:pb-0">
              <Navbar />
              <main className="flex-1">
                <HelpCenterPage />
              </main>
              <ChatbotWidget />
              <Footer onSwitchToAdmin={() => goTo('/admin')} />
            </div>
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
