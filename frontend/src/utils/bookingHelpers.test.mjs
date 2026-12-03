import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatRupiah,
  formatHourRange,
  isValidIndonesianPhone,
  isValidEmail,
  isSlotInSelectedRange,
  getDurationOptions,
  computePreviewPrice,
} from './bookingHelpers.js';

test('formatRupiah formats Indonesian currency cleanly', () => {
  assert.equal(formatRupiah(150000), 'Rp 150.000');
  assert.equal(formatRupiah(0), 'Rp 0');
});

test('formatHourRange formats start and end hours', () => {
  assert.equal(formatHourRange(6, 2), '06:00 – 08:00');
  assert.equal(formatHourRange(22, 2), '22:00 – 24:00');
});

test('isValidIndonesianPhone validates 08, 62, and +62 prefixes', () => {
  assert.equal(isValidIndonesianPhone('081234567890'), true);
  assert.equal(isValidIndonesianPhone('+62812-3456-7890'), true);
  assert.equal(isValidIndonesianPhone('12345'), false);
  assert.equal(isValidIndonesianPhone(''), false);
});

test('getDurationOptions detects intermediate booked slot collisions', () => {
  const mockSlots = [
    { hour: 16, isAvailable: true, futsalPrice: 100000, serbagunaPrice: 300000 },
    { hour: 17, isAvailable: true, futsalPrice: 150000, serbagunaPrice: 300000 },
    { hour: 18, isAvailable: false, futsalPrice: 150000, serbagunaPrice: 300000 },
    { hour: 19, isAvailable: true, futsalPrice: 150000, serbagunaPrice: 300000 },
  ];

  const options = getDurationOptions(mockSlots, 16, 4);
  assert.equal(options.length, 4);
  assert.equal(options[0].isAvailable, true); // 16-17
  assert.equal(options[1].isAvailable, true); // 16-18
  assert.equal(options[2].isAvailable, false); // 16-19 collides at 18
  assert.equal(options[2].conflictHour, 18);
});

test('computePreviewPrice calculates mixed day and night rates accurately', () => {
  const mockSchedule = {
    isWeekend: false,
    holiday: { isHoliday: false },
    slots: [
      { hour: 16, isAvailable: true, futsalPrice: 100000, serbagunaPrice: 300000 },
      { hour: 17, isAvailable: true, futsalPrice: 150000, serbagunaPrice: 300000 },
    ],
  };

  const futsal = computePreviewPrice(mockSchedule, 'futsal', 16, 2);
  assert.equal(futsal.total, 250000);
  assert.equal(futsal.perHour, 125000);
  assert.equal(futsal.breakdown.length, 2);

  const hall = computePreviewPrice(mockSchedule, 'serbaguna', 16, 2);
  assert.equal(hall.total, 600000);
});

test('getDurationOptions supports 06:00 start and caps at 24:00', () => {
  const earlyOptions = getDurationOptions([], 6, 5);
  assert.equal(earlyOptions.length, 5);
  assert.equal(earlyOptions[0].endHour, 7);

  const lateOptions = getDurationOptions([], 22, 5);
  assert.equal(lateOptions.length, 2);
  assert.equal(lateOptions[1].endHour, 24);
});

test('isValidEmail validates standard email addresses', () => {
  assert.equal(isValidEmail('user@example.com'), true);
  assert.equal(isValidEmail('  fiori.lasdo@gmail.com '), true);
  assert.equal(isValidEmail('invalid-email'), false);
  assert.equal(isValidEmail('user@'), false);
  assert.equal(isValidEmail(''), false);
});

test('isSlotInSelectedRange highlights all consecutive slots for chosen duration', () => {
  assert.equal(isSlotInSelectedRange(18, 19, 3), false);
  assert.equal(isSlotInSelectedRange(19, 19, 3), true);
  assert.equal(isSlotInSelectedRange(20, 19, 3), true);
  assert.equal(isSlotInSelectedRange(21, 19, 3), true);
  assert.equal(isSlotInSelectedRange(22, 19, 3), false);
  assert.equal(isSlotInSelectedRange(10, 10, 1), true);
  assert.equal(isSlotInSelectedRange(11, 10, 1), false);
});
