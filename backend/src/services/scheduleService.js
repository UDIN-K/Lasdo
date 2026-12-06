const { sdk, DATABASE_ID, TABLES, listAll } = require('../db/tablesdb');
const { OPERATIONAL_HOURS } = require('../config/constants');
const { isWeekend, getHolidayInfo } = require('../utils/holidayHelper');
const { getPricing } = require('./pricingService');
const { calculateRentalPrice } = require('../utils/priceCalculator');
const { sweepExpiredBookings } = require('./paymentExpiry');

async function getDailySchedule(dateStr) {
  // Ambil semua booking aktif di tanggal tersebut. Pesanan yang belum dibayar
  // dan sudah lewat timeout 10 menit otomatis dibatalkan & slotnya bebas lagi.
  const rawBookings = await listAll(TABLES.bookings, [
    sdk.Query.equal('date', dateStr),
    sdk.Query.notEqual('booking_status', 'Dibatalkan'),
  ]);
  const activeBookings = (
    await sweepExpiredBookings(rawBookings)
  ).filter((b) => b.booking_status !== 'Dibatalkan');

  const weekend = isWeekend(dateStr);
  const holiday = getHolidayInfo(dateStr);
  const pricing = await getPricing();

  // Susun slot jam 06:00 sampai 23:00 (18 slot 1-jam)
  const slots = [];
  for (let hour = OPERATIONAL_HOURS.MIN_SLOT; hour <= OPERATIONAL_HOURS.MAX_SLOT; hour++) {
    const endHour = hour + 1;
    const timeLabel = `${String(hour).padStart(2, '0')}:00 - ${String(endHour).padStart(2, '0')}:00`;

    // Cari apakah ada booking yang mencakup jam ini
    const matchedBooking = activeBookings.find(
      (b) => hour >= b.start_hour && hour < b.end_hour
    );

    // Hitung tarif estimasi untuk slot ini jika futsal & serbaguna
    const futsalPricing = calculateRentalPrice({
      serviceType: 'futsal',
      date: dateStr,
      startHour: hour,
      duration: 1,
      pricing,
    });

    const serbagunaPricing = calculateRentalPrice({
      serviceType: 'serbaguna',
      date: dateStr,
      startHour: hour,
      duration: 1,
      pricing,
    });

    slots.push({
      hour,
      endHour,
      timeLabel,
      isAvailable: !matchedBooking,
      futsalPrice: futsalPricing.totalPrice,
      serbagunaPrice: serbagunaPricing.totalPrice,
      booking: matchedBooking
        ? {
            id: matchedBooking.id,
            booking_code: matchedBooking.booking_code,
            service_type: matchedBooking.service_type,
            customer_name: matchedBooking.customer_name,
            booking_status: matchedBooking.booking_status,
            payment_status: matchedBooking.payment_status,
            start_hour: matchedBooking.start_hour,
            end_hour: matchedBooking.end_hour,
          }
        : null,
    });
  }

  return {
    date: dateStr,
    isWeekend: weekend,
    holiday,
    operationalHours: `${String(OPERATIONAL_HOURS.START).padStart(2, '0')}:00 - ${String(OPERATIONAL_HOURS.END).padStart(2, '0')}:00 WIB`,
    totalSlots: slots.length,
    availableSlotsCount: slots.filter((s) => s.isAvailable).length,
    bookedSlotsCount: slots.filter((s) => !s.isAvailable).length,
    slots,
    activeBookings,
  };
}

module.exports = {
  getDailySchedule,
};