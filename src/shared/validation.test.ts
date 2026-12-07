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
import {
  buildEnquiryWhatsAppMessage,
  buildOwnerWhatsAppUrl,
  normalizeOwnerDigits,
  OWNER_PHONE_DISPLAY,
  OWNER_PHONE_E164,
  OWNER_PHONE_TEL,
  OWNER_WHATSAPP,
  resolveOwnerContact,
} from '../data/contact';
import {
  buildPlatformBookingUrl,
  FALLBACK_PLATFORMS,
  findBestPlatformTotal,
  formatCheckedDate,
  formatPlatformRating,
  hasFreshPlatformPrice,
  normalizePlatformRow,
  sortPlatforms,
} from './platforms';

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

test('Owner contact normalization and Settings fallback', () => {
  assert.equal(OWNER_PHONE_DISPLAY, '+91 82757 52262');
  assert.equal(OWNER_PHONE_TEL, 'tel:+918275752262');
  assert.equal(OWNER_PHONE_E164, '+918275752262');
  assert.equal(OWNER_WHATSAPP, '918275752262');

  assert.equal(normalizeOwnerDigits('8275752262'), '918275752262');
  assert.equal(normalizeOwnerDigits('+91 82757-52262'), '918275752262');
  assert.equal(normalizeOwnerDigits('08275752262'), '918275752262');
  assert.equal(normalizeOwnerDigits(''), '918275752262');

  const fallback = resolveOwnerContact({ phone: '', whatsapp: '' });
  assert.equal(fallback.phoneDisplay, '+91 82757 52262');
  assert.equal(fallback.phoneTel, 'tel:+918275752262');
  assert.equal(fallback.phoneE164, '+918275752262');
  assert.equal(fallback.whatsappNumber, '918275752262');

  const overridden = resolveOwnerContact({ phone: '8275752262', whatsapp: '+91 82757-52262' });
  assert.equal(overridden.phoneDisplay, '+91 82757 52262');
  assert.equal(overridden.phoneTel, 'tel:+918275752262');
  assert.equal(overridden.whatsappNumber, '918275752262');

  const url = buildOwnerWhatsAppUrl('', 'Hello!');
  assert.equal(url, 'https://wa.me/918275752262?text=Hello!');
});

test('WhatsApp enquiry message format, optional lines, and 900-char limit', () => {
  const bookMsg = buildEnquiryWhatsAppMessage({
    kind: 'book',
    name: 'Aarav Deshmukh',
    phone: '8275752262',
    checkIn: '2026-12-10',
    checkOut: '2026-12-12',
    nights: 2,
    room: 'Deluxe AC Room (103)',
    guests: 2,
    message: 'Arriving around 1 PM.',
    refId: 'INQ-20261201-001',
  });
  assert.equal(
    bookMsg,
    [
      'Hello Bhosale Holiday and Stay! I would like to book a stay.',
      'Name: Aarav Deshmukh',
      'Phone: 8275752262',
      'Dates: 2026-12-10 to 2026-12-12 (2 nights)',
      'Room: Deluxe AC Room (103)',
      'Guests: 2',
      'Message: Arriving around 1 PM.',
      'Ref: INQ-20261201-001',
    ].join('\n'),
  );

  // Question omits unfilled Dates, Room, Guests, Ref
  const questionMsg = buildEnquiryWhatsAppMessage({
    kind: 'question',
    name: 'Meera Joshi',
    phone: '8275752262',
    message: 'Is parking available?',
  });
  assert.equal(
    questionMsg,
    [
      'Hello Bhosale Holiday and Stay! I would like to ask a question.',
      'Name: Meera Joshi',
      'Phone: 8275752262',
      'Message: Is parking available?',
    ].join('\n'),
  );
  assert.equal(questionMsg.includes('Dates:'), false);
  assert.equal(questionMsg.includes('Room:'), false);
  assert.equal(questionMsg.includes('Guests:'), false);
  assert.equal(questionMsg.includes('Ref:'), false);

  // Truncates only free-text Message when very long, staying strictly under 900 chars and keeping Ref
  const longMsg = buildEnquiryWhatsAppMessage({
    kind: 'book',
    name: 'Aarav Deshmukh',
    phone: '8275752262',
    checkIn: '2026-12-10',
    checkOut: '2026-12-12',
    nights: 2,
    room: 'Deluxe AC Room (103)',
    guests: 2,
    message: 'X'.repeat(1200),
    refId: 'INQ-20261201-999',
  });
  assert.ok(longMsg.length < 900);
  assert.ok(longMsg.endsWith('Ref: INQ-20261201-999'));
  assert.ok(longMsg.includes('…\nRef: INQ-20261201-999'));
});

test('Platform normalization, freshness (>14 days), sorting, and date-aware URLs', () => {
  const today = '2026-12-08';

  const booking = normalizePlatformRow({
    Platform: 'Booking.com',
    Rank: '1',
    Rating: '8.4',
    Reviews: '120',
    Price: '1,350',
    Taxes: '180',
    PriceUpdated: '2026-12-05',
    URL: FALLBACK_PLATFORMS[0].URL,
    Active: 'TRUE',
  });
  const mmt = normalizePlatformRow({
    Platform: 'MakeMyTrip',
    Rank: '2',
    Rating: '4.3',
    Reviews: '85',
    Price: '1150',
    Taxes: '140',
    PriceUpdated: '2026-12-07T00:00:00.000Z',
    URL: FALLBACK_PLATFORMS[1].URL,
    Active: true,
  });
  const agodaStale = normalizePlatformRow({
    Platform: 'Agoda',
    Rank: '3',
    Rating: '8.6',
    Reviews: '40',
    Price: '999',
    Taxes: '100',
    PriceUpdated: '2026-11-20', // 18 days old -> stale!
    URL: FALLBACK_PLATFORMS[2].URL,
    Active: true,
  });
  const goibiboNoPrice = normalizePlatformRow({
    Platform: 'Goibibo',
    Rank: '4',
    Rating: '',
    Reviews: '',
    Price: '',
    Taxes: '',
    PriceUpdated: '',
    URL: FALLBACK_PLATFORMS[3].URL,
    Active: true,
  });
  const tripAdvisor = normalizePlatformRow({
    Platform: 'TripAdvisor',
    Rank: '6',
    Rating: '4.5',
    Reviews: '32',
    Price: '1000', // must NEVER be shown for TripAdvisor
    Taxes: '100',
    PriceUpdated: '2026-12-08',
    URL: FALLBACK_PLATFORMS[5].URL,
    Active: true,
  });

  assert.equal(booking.Price, 1350);
  assert.equal(booking.Taxes, 180);
  assert.equal(booking.Rating, 8.4);
  assert.equal(booking.Reviews, 120);
  assert.equal(mmt.PriceUpdated, '2026-12-07');
  assert.equal(formatCheckedDate('2026-12-05'), '5 Dec');
  assert.equal(formatPlatformRating(booking.Rating, booking.Reviews), '8.4 · 120 reviews');
  assert.equal(formatPlatformRating(null, 50), null);

  assert.equal(hasFreshPlatformPrice(booking, today), true);
  assert.equal(hasFreshPlatformPrice(mmt, today), true);
  assert.equal(hasFreshPlatformPrice(agodaStale, today), false);
  assert.equal(hasFreshPlatformPrice(goibiboNoPrice, today), false);
  assert.equal(hasFreshPlatformPrice(tripAdvisor, today), false);

  const list = [tripAdvisor, goibiboNoPrice, agodaStale, mmt, booking];
  assert.equal(findBestPlatformTotal(list, today), 1290); // MMT 1150 + 140

  assert.deepEqual(
    sortPlatforms(list, 'popular', today).map((p) => p.Platform),
    ['Booking.com', 'MakeMyTrip', 'Agoda', 'Goibibo', 'TripAdvisor'],
  );
  assert.deepEqual(
    sortPlatforms(list, 'lowest', today).map((p) => p.Platform),
    ['MakeMyTrip', 'Booking.com', 'Agoda', 'Goibibo', 'TripAdvisor'],
  );
  assert.deepEqual(
    sortPlatforms(list, 'rated', today).map((p) => p.Platform),
    ['Agoda', 'Booking.com', 'TripAdvisor', 'MakeMyTrip', 'Goibibo'],
  );

  // Plain URLs when no dates chosen
  assert.equal(
    buildPlatformBookingUrl('Booking.com', FALLBACK_PLATFORMS[0].URL, null),
    FALLBACK_PLATFORMS[0].URL,
  );

  const stay = { checkIn: '2026-12-15', checkOut: '2026-12-18', guests: 3 };
  const bookingUrl = new URL(buildPlatformBookingUrl('Booking.com', FALLBACK_PLATFORMS[0].URL, stay));
  assert.equal(bookingUrl.searchParams.get('checkin'), '2026-12-15');
  assert.equal(bookingUrl.searchParams.get('checkout'), '2026-12-18');
  assert.equal(bookingUrl.searchParams.get('group_adults'), '3');
  assert.equal(bookingUrl.searchParams.get('group_children'), '0');
  assert.equal(bookingUrl.searchParams.get('no_rooms'), '1');

  const mmtUrl = new URL(buildPlatformBookingUrl('MakeMyTrip', FALLBACK_PLATFORMS[1].URL, stay));
  assert.equal(mmtUrl.searchParams.get('checkin'), '12152026');
  assert.equal(mmtUrl.searchParams.get('checkout'), '12182026');
  assert.equal(mmtUrl.searchParams.get('roomCount'), '1');
  assert.equal(mmtUrl.searchParams.get('totalGuestCount'), '3');
  assert.equal(mmtUrl.searchParams.get('roomStayQualifier'), '3e0e');

  const agodaUrl = new URL(buildPlatformBookingUrl('Agoda', FALLBACK_PLATFORMS[2].URL, stay));
  assert.equal(agodaUrl.searchParams.get('checkIn'), '2026-12-15');
  assert.equal(agodaUrl.searchParams.get('los'), '3');
  assert.equal(agodaUrl.searchParams.get('adults'), '3');
  assert.equal(agodaUrl.searchParams.get('children'), '0');
  assert.equal(agodaUrl.searchParams.get('rooms'), '1');

  const goibiboUrl = new URL(buildPlatformBookingUrl('Goibibo', FALLBACK_PLATFORMS[3].URL, stay));
  assert.equal(goibiboUrl.searchParams.get('checkin'), '20261215');
  assert.equal(goibiboUrl.searchParams.get('checkout'), '20261218');
  assert.equal(goibiboUrl.searchParams.get('roomString'), '1-3-0');

  const ixigoUrl = new URL(buildPlatformBookingUrl('ixigo', FALLBACK_PLATFORMS[4].URL, stay));
  assert.equal(ixigoUrl.searchParams.get('checkinDate'), '15122026');
  assert.equal(ixigoUrl.searchParams.get('checkoutDate'), '18122026');
  assert.equal(ixigoUrl.searchParams.get('adultCount'), '3');
  assert.equal(ixigoUrl.searchParams.get('roomCount'), '1');
  assert.equal(ixigoUrl.searchParams.get('childCount'), '0');

  // TripAdvisor: no dates ever added
  assert.equal(
    buildPlatformBookingUrl('TripAdvisor', FALLBACK_PLATFORMS[5].URL, stay),
    FALLBACK_PLATFORMS[5].URL,
  );
});


