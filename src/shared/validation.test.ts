import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateNights,
  calculateStayEstimate,
  escapeCsvCell,
  expandInclusiveDates,
  expandStayDates,
  formatINR,
  hasDateConflict,
  isSafeImageOrLinkUrl,
  isValidIndianPhone,
  normalizeIndianPhone,
  parseBoolean,
  sanitizeAllowedAmenities,
  validateInquiryPayload,
  validateReviewPayload,
} from './validation';

test('Indian mobile phone normalization and validation', () => {
  assert.equal(normalizeIndianPhone('+91 98221-44567'), '9822144567');
  assert.equal(normalizeIndianPhone('919822144567'), '9822144567');
  assert.equal(normalizeIndianPhone('09822144567'), '9822144567');
  assert.equal(isValidIndianPhone('+91 9822144567'), true);
  assert.equal(isValidIndianPhone('6000012345'), true);
  assert.equal(isValidIndianPhone('5123456789'), false); // must start with 6-9
  assert.equal(isValidIndianPhone('982214456'), false); // only 9 digits
  assert.equal(isValidIndianPhone('abc1234567'), false);
});

test('Stay nights, date expansion, and INR estimate math', () => {
  assert.equal(calculateNights('2026-12-10', '2026-12-13'), 3);
  assert.equal(calculateNights('2026-12-10', '2026-12-10'), 0);
  assert.equal(calculateNights('2026-12-12', '2026-12-10'), 0);
  assert.deepEqual(expandStayDates('2026-12-10', '2026-12-12'), ['2026-12-10', '2026-12-11']);
  assert.deepEqual(expandInclusiveDates('2026-12-10', '2026-12-12'), [
    '2026-12-10',
    '2026-12-11',
    '2026-12-12',
  ]);

  const estimate = calculateStayEstimate(2781, 319, 2);
  assert.equal(estimate.roomTotal, 5562);
  assert.equal(estimate.taxesTotal, 638);
  assert.equal(estimate.total, 6200);
  assert.equal(formatINR(48250), '₹48,250');
});

test('Conflict detection against confirmed bookings and ALL/room blocks', () => {
  const bookings = [
    {
      BookingID: 'BKG-1',
      RoomID: 'R103',
      CheckIn: '2026-12-10',
      CheckOut: '2026-12-13',
      Status: 'Confirmed' as const,
    },
    {
      BookingID: 'BKG-2',
      RoomID: 'R103',
      CheckIn: '2026-12-15',
      CheckOut: '2026-12-17',
      Status: 'Cancelled' as const,
    },
  ];
  const blocks = [
    { Date: '2026-12-20', RoomID: 'ALL' },
    { Date: '2026-12-25', RoomID: 'R105' },
  ];

  // Overlaps confirmed booking
  assert.equal(hasDateConflict('R103', '2026-12-12', '2026-12-14', bookings, blocks).conflict, true);
  // Check-in on checkout date of existing booking is allowed
  assert.equal(hasDateConflict('R103', '2026-12-13', '2026-12-15', bookings, blocks).conflict, false);
  // Cancelled booking does not conflict
  assert.equal(hasDateConflict('R103', '2026-12-15', '2026-12-17', bookings, blocks).conflict, false);
  // ALL block conflicts for any room
  assert.equal(hasDateConflict('R101', '2026-12-19', '2026-12-21', bookings, blocks).conflict, true);
  // Room-specific block only affects that room
  assert.equal(hasDateConflict('R105', '2026-12-25', '2026-12-26', bookings, blocks).conflict, true);
  assert.equal(hasDateConflict('R101', '2026-12-25', '2026-12-26', bookings, blocks).conflict, false);
});

test('Amenities allowlist strictly excludes forbidden amenities', () => {
  const cleaned = sanitizeAllowedAmenities(
    'Parking, Wi-Fi, Housekeeping, Fire extinguisher, Balcony, AC, Safe, Hot and cold water',
  );
  assert.deepEqual(cleaned, ['Parking', 'Balcony', 'Air conditioning', 'Safe', 'Hot and cold water']);
});

test('CSV formula injection protection and safe URLs', () => {
  assert.equal(escapeCsvCell('=CMD()'), "'=CMD()");
  assert.equal(escapeCsvCell('+919822144567'), "'+919822144567");
  assert.equal(escapeCsvCell('-100'), "'-100");
  assert.equal(escapeCsvCell('@SUM(A1)'), "'@SUM(A1)");
  assert.equal(escapeCsvCell('Hello, "Konkan"'), '"Hello, ""Konkan"""');

  assert.equal(isSafeImageOrLinkUrl('https://example.com/photo.jpg'), true);
  assert.equal(isSafeImageOrLinkUrl('/src/assets/images/test.jpg'), true);
  assert.equal(isSafeImageOrLinkUrl('javascript:alert(1)'), false);
  assert.equal(isSafeImageOrLinkUrl('data:text/html,<script>'), false);
  assert.equal(isSafeImageOrLinkUrl('//evil.com/x.js'), false);
});

test('Sheet boolean parsing and payload validation', () => {
  assert.equal(parseBoolean('TRUE'), true);
  assert.equal(parseBoolean('FALSE'), false);
  assert.equal(parseBoolean(true), true);

  const goodBooking = validateInquiryPayload(
    {
      name: 'Rohan Kulkarni',
      phone: '+91 9822144567',
      email: 'rohan@example.com',
      type: 'Booking Request',
      checkIn: '2026-12-10',
      checkOut: '2026-12-12',
      guests: 2,
      message: 'Arriving around 1 PM.',
    },
    '2026-11-28',
  );
  assert.equal(goodBooking.valid, true);

  const pastBooking = validateInquiryPayload(
    {
      name: 'A',
      phone: '12345',
      type: 'Booking Request',
      checkIn: '2026-11-01',
      checkOut: '2026-11-01',
      guests: 25,
    },
    '2026-11-28',
  );
  assert.equal(pastBooking.valid, false);
  assert.ok(pastBooking.errors.name);
  assert.ok(pastBooking.errors.phone);
  assert.ok(pastBooking.errors.checkIn);
  assert.ok(pastBooking.errors.checkOut);
  assert.ok(pastBooking.errors.guests);

  const goodReview = validateReviewPayload({
    name: 'Sneha Patil',
    city: 'Pune',
    stayMonth: 'November 2026',
    rating: 5,
    text: 'Peaceful rooms and very helpful host Susmej.',
  });
  assert.equal(goodReview.valid, true);
});
