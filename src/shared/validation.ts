import type { BlockedDate, Booking, InquirySource, InquiryType, RawRoomRow, Room } from './types';

// Strictly allowed amenities per Property Facts (Section 4)
// Wi-Fi, housekeeping, and fire extinguishers are explicitly forbidden.
export const ALLOWED_AMENITIES = [
  'Parking',
  'Air conditioning',
  'CCTV',
  'Safe',
  'Balcony',
  'Hot and cold water',
  'Power backup',
  'Towels',
] as const;

export type AllowedAmenity = (typeof ALLOWED_AMENITIES)[number];

const AMENITY_SYNONYMS: Record<string, AllowedAmenity> = {
  parking: 'Parking',
  'parking on site': 'Parking',
  'free parking': 'Parking',
  ac: 'Air conditioning',
  'air conditioning': 'Air conditioning',
  'air conditioning (room controlled)': 'Air conditioning',
  cctv: 'CCTV',
  'cctv security': 'CCTV',
  safe: 'Safe',
  'safety locker': 'Safe',
  balcony: 'Balcony',
  'hot and cold water': 'Hot and cold water',
  'hot/cold water': 'Hot and cold water',
  'power backup': 'Power backup',
  towels: 'Towels',
  'fresh towels': 'Towels',
};

/** Parse text or number from Google Sheets safely */
export function parseNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const cleaned = value.replace(/[₹,\s]/g, '').trim();
    if (!cleaned) return fallback;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback;
}

/** Parse nullable integer (e.g. MaxGuests where empty means omit limit) */
export function parseOptionalInt(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = parseNumber(value, NaN);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.floor(n);
}

/** Parse Google Sheets booleans (true, "TRUE", "true", "FALSE", false) */
export function parseBoolean(value: unknown, fallback = false): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const v = value.trim().toUpperCase();
    if (v === 'TRUE' || v === 'YES' || v === '1') return true;
    if (v === 'FALSE' || v === 'NO' || v === '0') return false;
  }
  if (typeof value === 'number') return value !== 0;
  return fallback;
}

/** Allow only safe http(s) URLs or local root-relative asset paths */
export function isSafeImageOrLinkUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/** Filter and normalize amenities strictly to the approved Section 4 list */
export function sanitizeAllowedAmenities(raw: string | string[] | undefined): AllowedAmenity[] {
  const items = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/[,|;\n]+/)
      : [];
  const seen = new Set<AllowedAmenity>();
  for (const item of items) {
    const normalized = item.trim().toLowerCase();
    if (!normalized) continue;
    // Explicitly block forbidden amenities
    if (
      normalized.includes('wi-fi') ||
      normalized.includes('wifi') ||
      normalized.includes('housekeeping') ||
      normalized.includes('fire extinguisher')
    ) {
      continue;
    }
    const mapped = AMENITY_SYNONYMS[normalized];
    if (mapped) {
      seen.add(mapped);
    }
  }
  return Array.from(seen);
}

/** Parse comma-separated ImageURLs from Sheets and discard unsafe URLs */
export function parseImageUrls(raw: string | string[] | undefined): string[] {
  const items = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(',')
      : [];
  return items.map((s) => s.trim()).filter((s) => isSafeImageOrLinkUrl(s));
}

function pickRowField(record: Record<string, unknown>, ...candidates: string[]): unknown {
  for (const key of candidates) {
    if (key in record && record[key] !== undefined) return record[key];
  }
  const normalizedMap = new Map<string, unknown>();
  for (const [k, v] of Object.entries(record)) {
    normalizedMap.set(k.toLowerCase().replace(/[\s_-]+/g, ''), v);
  }
  for (const key of candidates) {
    const norm = key.toLowerCase().replace(/[\s_-]+/g, '');
    if (normalizedMap.has(norm)) return normalizedMap.get(norm);
  }
  return undefined;
}

/** Normalize a raw Google Sheet Room row into typed Room */
export function normalizeRoomRow(raw: RawRoomRow): Room {
  const rec = (raw && typeof raw === 'object' ? raw : {}) as unknown as Record<string, unknown>;
  const roomNumber = String(pickRowField(rec, 'RoomNumber', 'Room Number', 'Number') ?? '').trim();
  const roomId =
    String(pickRowField(rec, 'RoomID', 'Room ID', 'ID') ?? '').trim() ||
    (roomNumber ? `R${roomNumber}` : '');

  return {
    RoomID: roomId,
    RoomNumber: roomNumber,
    Name: String(pickRowField(rec, 'Name', 'RoomName', 'Room Name', 'Title') ?? '').trim(),
    Type: String(pickRowField(rec, 'Type', 'RoomType', 'Category') ?? '').trim() || 'Non-AC',
    Beds: String(pickRowField(rec, 'Beds', 'BedSetup', 'Bed Info') ?? '').trim(),
    MaxGuests: parseOptionalInt(pickRowField(rec, 'MaxGuests', 'Max Guests', 'Capacity')),
    ListedPrice: parseNumber(pickRowField(rec, 'ListedPrice', 'Listed Price', 'MRP'), 0),
    OfferPrice: parseNumber(pickRowField(rec, 'OfferPrice', 'Offer Price', 'Price', 'Rate'), 0),
    Taxes: parseNumber(pickRowField(rec, 'Taxes', 'TaxesAndFees', 'Tax'), 0),
    Amenities: sanitizeAllowedAmenities(
      pickRowField(rec, 'Amenities', 'Facilities') as string | string[] | undefined,
    ),
    Description: String(pickRowField(rec, 'Description', 'Details', 'Summary') ?? '').trim(),
    ImageURLs: parseImageUrls(
      pickRowField(rec, 'ImageURLs', 'Image URLs', 'Images', 'Photos') as
        | string
        | string[]
        | undefined,
    ),
    Active: parseBoolean(pickRowField(rec, 'Active', 'Enabled', 'Visible', 'IsActive'), true),
    SortOrder: parseNumber(pickRowField(rec, 'SortOrder', 'Sort Order', 'Order'), 99),
  };
}

/** Format Indian Rupees with Indian numbering system (e.g. ₹12,500) */
export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(safe);
}

/** Normalize Indian mobile number: strips spaces, hyphens, optional +91/91/0 prefix -> 10 digits */
export function normalizeIndianPhone(raw: string): string {
  const digits = String(raw || '').replace(/[\s\-()]/g, '').trim();
  if (digits.startsWith('+91') && digits.length === 13) {
    return digits.slice(3);
  }
  if (digits.startsWith('91') && digits.length === 12) {
    return digits.slice(2);
  }
  if (digits.startsWith('0') && digits.length === 11) {
    return digits.slice(1);
  }
  return digits;
}

/** Validate Indian mobile number: 10 digits starting with 6-9 (optional +91 accepted) */
export function isValidIndianPhone(raw: string): boolean {
  const normalized = normalizeIndianPhone(raw);
  return /^[6-9]\d{9}$/.test(normalized);
}

/** Validate email format when optionally provided */
export function isValidOptionalEmail(raw: string | undefined): boolean {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

/** Return today's date in Asia/Kolkata as yyyy-MM-dd */
export function getTodayIST(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

/** Return current timestamp in Asia/Kolkata as yyyy-MM-ddTHH:mm:ss */
export function formatISTTimestamp(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}:${get('second')}`;
}

/** Check yyyy-MM-dd strict calendar date string */
export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Calculate nights between yyyy-MM-dd checkIn and checkOut */
export function calculateNights(checkIn: string, checkOut: string): number {
  if (!isValidIsoDate(checkIn) || !isValidIsoDate(checkOut)) return 0;
  const [y1, m1, d1] = checkIn.split('-').map(Number);
  const [y2, m2, d2] = checkOut.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  const diff = Math.round((t2 - t1) / 86_400_000);
  return diff > 0 ? diff : 0;
}

/** Expand stay nights [checkIn, checkOut) into array of yyyy-MM-dd strings */
export function expandStayDates(checkIn: string, checkOut: string): string[] {
  const nights = calculateNights(checkIn, checkOut);
  if (nights <= 0) return [];
  const [y, m, d] = checkIn.split('-').map(Number);
  const dates: string[] = [];
  for (let i = 0; i < nights; i++) {
    const dt = new Date(Date.UTC(y, m - 1, d + i));
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    dates.push(`${yy}-${mm}-${dd}`);
  }
  return dates;
}

/** Expand inclusive date range [start, end] */
export function expandInclusiveDates(start: string, end: string): string[] {
  if (!isValidIsoDate(start) || !isValidIsoDate(end) || end < start) return [];
  const [y1, m1, d1] = start.split('-').map(Number);
  const [y2, m2, d2] = end.split('-').map(Number);
  const days = Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
  if (days < 0 || days > 90) return [];
  const dates: string[] = [];
  for (let i = 0; i <= days; i++) {
    const dt = new Date(Date.UTC(y1, m1 - 1, d1 + i));
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    dates.push(`${yy}-${mm}-${dd}`);
  }
  return dates;
}

/** Compute stay price estimate: nights x (OfferPrice + Taxes) */
export function calculateStayEstimate(offerPrice: number, taxes: number, nights: number) {
  const safeNights = Math.max(0, Math.floor(nights));
  const roomTotal = safeNights * Math.max(0, offerPrice);
  const taxesTotal = safeNights * Math.max(0, taxes);
  return {
    nights: safeNights,
    roomTotal,
    taxesTotal,
    total: roomTotal + taxesTotal,
  };
}

/** Check whether a room + [checkIn, checkOut) conflicts with confirmed bookings or blocked dates */
export function hasDateConflict(
  roomId: string,
  checkIn: string,
  checkOut: string,
  bookings: Pick<Booking, 'BookingID' | 'RoomID' | 'CheckIn' | 'CheckOut' | 'Status'>[],
  blockedDates: Pick<BlockedDate, 'Date' | 'RoomID'>[],
  ignoreBookingId?: string,
): { conflict: boolean; reason?: string } {
  const stayDates = expandStayDates(checkIn, checkOut);
  if (stayDates.length === 0) return { conflict: false };
  const staySet = new Set(stayDates);

  for (const block of blockedDates) {
    if ((block.RoomID === roomId || block.RoomID === 'ALL') && staySet.has(block.Date)) {
      return { conflict: true, reason: `Date ${block.Date} is blocked for ${block.RoomID}.` };
    }
  }

  for (const b of bookings) {
    if (b.Status !== 'Confirmed') continue;
    if (ignoreBookingId && b.BookingID === ignoreBookingId) continue;
    if (b.RoomID !== roomId && roomId !== 'ALL') continue;
    const bDates = expandStayDates(b.CheckIn, b.CheckOut);
    const overlap = bDates.find((d) => staySet.has(d));
    if (overlap) {
      return {
        conflict: true,
        reason: `Overlaps confirmed booking ${b.BookingID} on ${overlap}.`,
      };
    }
  }

  return { conflict: false };
}

/** Escape a CSV cell and prevent spreadsheet formula injection (=, +, -, @, tab, CR) */
export function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** Build WhatsApp deep link with sanitized phone and URL-encoded message */
export function buildWhatsAppUrl(whatsappNumber: string, message: string): string {
  let digits = String(whatsappNumber || '').replace(/[^\d]/g, '');
  if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  const full = digits.length === 10 ? `91${digits}` : digits;
  if (!full) return '#';
  return `https://wa.me/${full}?text=${encodeURIComponent(message)}`;
}

export interface InquiryValidationInput {
  name?: string;
  phone?: string;
  email?: string;
  message?: string;
  type?: InquiryType;
  source?: InquirySource;
  room?: string;
  checkIn?: string;
  checkOut?: string;
  guests?: number | string;
}

export function validateInquiryPayload(
  input: InquiryValidationInput,
  todayIST: string = getTodayIST(),
): { valid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const name = String(input.name || '').trim();
  const phone = String(input.phone || '').trim();
  const email = String(input.email || '').trim();
  const message = String(input.message || '').trim();

  if (name.length < 2 || name.length > 100) {
    errors.name = 'Please enter your full name (2–100 characters).';
  }
  if (!isValidIndianPhone(phone)) {
    errors.phone = 'Enter a valid 10-digit Indian mobile number (starts with 6–9).';
  }
  if (!isValidOptionalEmail(email)) {
    errors.email = 'Please enter a valid email address.';
  }
  if (message.length > 500) {
    errors.message = 'Message must be 500 characters or fewer.';
  }

  const isBooking = input.type === 'Booking Request';
  const hasCheckIn = Boolean(input.checkIn);
  const hasCheckOut = Boolean(input.checkOut);

  if (isBooking || hasCheckIn || hasCheckOut) {
    if (!input.checkIn || !isValidIsoDate(input.checkIn)) {
      errors.checkIn = 'Please select a valid check-in date.';
    } else if (input.checkIn < todayIST) {
      errors.checkIn = 'Check-in date cannot be in the past.';
    }
    if (!input.checkOut || !isValidIsoDate(input.checkOut)) {
      errors.checkOut = 'Please select a valid check-out date.';
    } else if (input.checkIn && input.checkOut <= input.checkIn) {
      errors.checkOut = 'Check-out date must be after check-in date.';
    }
  }

  if (input.guests !== undefined && input.guests !== '') {
    const g = parseNumber(input.guests, NaN);
    if (!Number.isInteger(g) || g < 1 || g > 20) {
      errors.guests = 'Guests must be between 1 and 20.';
    }
  } else if (isBooking) {
    errors.guests = 'Please select number of guests (1–20).';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export interface ReviewValidationInput {
  name?: string;
  city?: string;
  stayMonth?: string;
  rating?: number | string;
  text?: string;
}

export function validateReviewPayload(
  input: ReviewValidationInput,
): { valid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const name = String(input.name || '').trim();
  const city = String(input.city || '').trim();
  const stayMonth = String(input.stayMonth || '').trim();
  const rating = parseNumber(input.rating, NaN);
  const text = String(input.text || '').trim();

  if (name.length < 2 || name.length > 80) {
    errors.name = 'Please enter your name.';
  }
  if (city.length < 2 || city.length > 80) {
    errors.city = 'Please enter your city.';
  }
  if (!stayMonth || stayMonth.length > 40) {
    errors.stayMonth = 'Please select the month of your stay.';
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    errors.rating = 'Please select a rating from 1 to 5 stars.';
  }
  if (text.length < 10 || text.length > 500) {
    errors.text = 'Please share a short review (10–500 characters).';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}
