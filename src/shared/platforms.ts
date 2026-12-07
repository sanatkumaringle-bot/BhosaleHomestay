import type { PlatformListing, RawPlatformRow, SelectedStayParams } from './types.js';
import {
  calculateNights,
  getTodayIST,
  isSafeImageOrLinkUrl,
  parseBoolean,
  parseNumber,
} from './validation.js';

export type PlatformSortMode = 'popular' | 'lowest' | 'rated';

export const PLATFORM_PRICE_MAX_AGE_DAYS = 14;

/**
 * Built-in fallback platform listings — links only, no prices.
 * Used silently when the Google Sheet cannot be reached or returns no active platforms.
 */
export const FALLBACK_PLATFORMS: PlatformListing[] = [
  {
    Platform: 'Booking.com',
    Rank: 1,
    Rating: null,
    Reviews: null,
    Price: null,
    Taxes: null,
    PriceUpdated: '',
    URL: 'https://www.booking.com/hotel/in/bhosale-homestay-bed-and-breakfast.html',
    Active: true,
  },
  {
    Platform: 'MakeMyTrip',
    Rank: 2,
    Rating: null,
    Reviews: null,
    Price: null,
    Taxes: null,
    PriceUpdated: '',
    URL: 'https://www.makemytrip.com/hotels/hotel-details/?hotelId=202602051157062103&city=CTXRG&country=IN',
    Active: true,
  },
  {
    Platform: 'Agoda',
    Rank: 3,
    Rating: null,
    Reviews: null,
    Price: null,
    Taxes: null,
    PriceUpdated: '',
    URL: 'https://www.agoda.com/bhosale-homestay-bed-and-breakfast/hotel/all/kurli-in.html',
    Active: true,
  },
  {
    Platform: 'Goibibo',
    Rank: 4,
    Rating: null,
    Reviews: null,
    Price: null,
    Taxes: null,
    PriceUpdated: '',
    URL: 'https://www.goibibo.com/hotels/hotel-details/?giHotelId=5743058612476538417&mmtId=202602051157062103&topHtlId=202602051157062103&cityCode=CTXRG&cc=IN&sType=hotel',
    Active: true,
  },
  {
    Platform: 'ixigo',
    Rank: 5,
    Rating: null,
    Reviews: null,
    Price: null,
    Taxes: null,
    PriceUpdated: '',
    URL: 'https://www.ixigo.com/hotels/4828187/details',
    Active: true,
  },
  {
    Platform: 'TripAdvisor',
    Rank: 6,
    Rating: null,
    Reviews: null,
    Price: null,
    Taxes: null,
    PriceUpdated: '',
    URL: 'https://www.tripadvisor.in/Hotel_Review-g641715-d34391009-Reviews-Bhosale_holiday_and_stay_rooms-Ratnagiri_Ratnagiri_District_Maharashtra.html',
    Active: true,
  },
];

function parseOptionalNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') {
    const cleaned = value.replace(/[₹,\s]/g, '').trim();
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** Normalize yyyy-MM-dd or ISO date string from Google Sheets into yyyy-MM-dd. */
export function normalizePlatformDate(value: unknown): string {
  if (!value) return '';
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, '0');
    const d = String(value.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const str = String(value).trim();
  if (!str) return '';
  const isoMatch = /^(\d{4}-\d{2}-\d{2})/.exec(str);
  if (isoMatch) return isoMatch[1];
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getUTCFullYear();
    const m = String(parsed.getUTCMonth() + 1).padStart(2, '0');
    const d = String(parsed.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return '';
}

export function normalizePlatformRow(raw: RawPlatformRow): PlatformListing {
  const platform = String(raw.Platform ?? '').trim();
  const url = String(raw.URL ?? '').trim();
  const safeUrl = isSafeImageOrLinkUrl(url) && /^https?:\/\//i.test(url) ? url : '';

  const rankNum = parseNumber(raw.Rank, 99);
  const ratingRaw = parseOptionalNumber(raw.Rating);
  const reviewsRaw = parseOptionalNumber(raw.Reviews);
  const priceRaw = parseOptionalNumber(raw.Price);
  const taxesRaw = parseOptionalNumber(raw.Taxes);

  return {
    Platform: platform,
    Rank: rankNum > 0 ? rankNum : 99,
    Rating: ratingRaw !== null && ratingRaw > 0 ? Math.round(ratingRaw * 10) / 10 : null,
    Reviews: reviewsRaw !== null && reviewsRaw >= 0 ? Math.round(reviewsRaw) : null,
    Price: priceRaw !== null && priceRaw > 0 ? Math.round(priceRaw) : null,
    Taxes: taxesRaw !== null && taxesRaw >= 0 ? Math.round(taxesRaw) : null,
    PriceUpdated: normalizePlatformDate(raw.PriceUpdated),
    URL: safeUrl,
    Active: parseBoolean(raw.Active, false),
  };
}

export function isTripAdvisorPlatform(platformName: string): boolean {
  return platformName.trim().toLowerCase().replace(/\s+/g, '').includes('tripadvisor');
}

/** Whole calendar day difference: todayIso - dateIso. Returns null if dateIso is invalid. */
export function daysSinceIsoDate(dateIso: string, todayIso = getTodayIST()): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso) || !/^\d{4}-\d{2}-\d{2}$/.test(todayIso)) {
    return null;
  }
  const [y1, m1, d1] = dateIso.split('-').map(Number);
  const [y2, m2, d2] = todayIso.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.floor((t2 - t1) / 86_400_000);
}

/** True when a row has a valid, fresh (<= 14 days old) price and is not TripAdvisor. */
export function hasFreshPlatformPrice(
  row: PlatformListing,
  todayIso = getTodayIST(),
): boolean {
  if (isTripAdvisorPlatform(row.Platform)) return false;
  if (row.Price === null || !Number.isFinite(row.Price) || row.Price <= 0) return false;
  if (row.PriceUpdated) {
    const age = daysSinceIsoDate(row.PriceUpdated, todayIso);
    if (age !== null && age > PLATFORM_PRICE_MAX_AGE_DAYS) {
      return false;
    }
  }
  return true;
}

export function getPlatformTotalNightly(
  row: PlatformListing,
  todayIso = getTodayIST(),
): number | null {
  if (!hasFreshPlatformPrice(row, todayIso) || row.Price === null) return null;
  return row.Price + (row.Taxes ?? 0);
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Format yyyy-MM-dd as "5 Dec". Returns empty string for invalid/missing date. */
export function formatCheckedDate(dateIso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return '';
  const [, mm, dd] = dateIso.split('-').map(Number);
  const mon = SHORT_MONTHS[mm - 1];
  if (!mon || !dd) return '';
  return `${dd} ${mon}`;
}

/** Format rating chip text: e.g. "8.4 · 120 reviews" or "8.4" when reviews missing. */
export function formatPlatformRating(rating: number | null, reviews: number | null): string | null {
  if (rating === null || !Number.isFinite(rating) || rating <= 0) return null;
  const ratingStr = rating.toFixed(1);
  if (reviews !== null && Number.isFinite(reviews) && reviews > 0) {
    return `${ratingStr} · ${reviews} ${reviews === 1 ? 'review' : 'reviews'}`;
  }
  return ratingStr;
}

/** Sort platform listings according to the active sort mode. */
export function sortPlatforms(
  rows: PlatformListing[],
  mode: PlatformSortMode,
  todayIso = getTodayIST(),
): PlatformListing[] {
  const copy = [...rows];
  copy.sort((a, b) => {
    if (mode === 'popular') {
      if (a.Rank !== b.Rank) return a.Rank - b.Rank;
      const revA = a.Reviews ?? -1;
      const revB = b.Reviews ?? -1;
      if (revA !== revB) return revB - revA;
      return a.Platform.localeCompare(b.Platform);
    }

    if (mode === 'lowest') {
      const totalA = getPlatformTotalNightly(a, todayIso);
      const totalB = getPlatformTotalNightly(b, todayIso);
      if (totalA !== null && totalB !== null) {
        if (totalA !== totalB) return totalA - totalB;
        return a.Rank - b.Rank;
      }
      if (totalA !== null) return -1;
      if (totalB !== null) return 1;
      return a.Rank - b.Rank;
    }

    // 'rated'
    const ratA = a.Rating ?? -1;
    const ratB = b.Rating ?? -1;
    if (ratA !== ratB) return ratB - ratA;
    const revA = a.Reviews ?? -1;
    const revB = b.Reviews ?? -1;
    if (revA !== revB) return revB - revA;
    return a.Rank - b.Rank;
  });
  return copy;
}

/** Find the lowest total nightly price (Price + Taxes) among rows with valid fresh prices. */
export function findBestPlatformTotal(
  rows: PlatformListing[],
  todayIso = getTodayIST(),
): number | null {
  let best: number | null = null;
  for (const row of rows) {
    const total = getPlatformTotalNightly(row, todayIso);
    if (total !== null && (best === null || total < best)) {
      best = total;
    }
  }
  return best;
}

/**
 * Build the platform outbound booking URL using the standard URL API.
 * Adds check-in, check-out and guest query parameters ONLY when the guest has chosen valid dates.
 * Never adds any tracking or affiliate parameters.
 */
export function buildPlatformBookingUrl(
  platformName: string,
  baseUrl: string,
  stay?: SelectedStayParams | null,
): string {
  const trimmedUrl = String(baseUrl || '').trim();
  if (!trimmedUrl) return '';

  const checkIn = stay?.checkIn?.trim() || '';
  const checkOut = stay?.checkOut?.trim() || '';
  const nights = calculateNights(checkIn, checkOut);
  if (
    !checkIn ||
    !checkOut ||
    nights <= 0 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(checkIn) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(checkOut)
  ) {
    return trimmedUrl;
  }

  const key = platformName.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  if (key.includes('tripadvisor')) {
    return trimmedUrl;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmedUrl);
  } catch {
    return trimmedUrl;
  }

  const host = parsed.hostname.toLowerCase();
  const n = Math.max(1, Math.min(20, Math.floor(Number(stay?.guests) || 2)));
  const [y1, m1, d1] = checkIn.split('-');
  const [y2, m2, d2] = checkOut.split('-');

  if (key.includes('booking') || host.includes('booking.com')) {
    parsed.searchParams.set('checkin', checkIn);
    parsed.searchParams.set('checkout', checkOut);
    parsed.searchParams.set('group_adults', String(n));
    parsed.searchParams.set('group_children', '0');
    parsed.searchParams.set('no_rooms', '1');
    return parsed.toString();
  }

  if (key.includes('agoda') || host.includes('agoda.com')) {
    parsed.searchParams.set('checkIn', checkIn);
    parsed.searchParams.set('los', String(nights));
    parsed.searchParams.set('adults', String(n));
    parsed.searchParams.set('children', '0');
    parsed.searchParams.set('rooms', '1');
    return parsed.toString();
  }

  if (key.includes('makemytrip') || host.includes('makemytrip.com')) {
    parsed.searchParams.set('checkin', `${m1}${d1}${y1}`);
    parsed.searchParams.set('checkout', `${m2}${d2}${y2}`);
    parsed.searchParams.set('roomCount', '1');
    parsed.searchParams.set('totalGuestCount', String(n));
    parsed.searchParams.set('roomStayQualifier', `${n}e0e`);
    return parsed.toString();
  }

  if (key.includes('goibibo') || host.includes('goibibo.com')) {
    parsed.searchParams.set('checkin', `${y1}${m1}${d1}`);
    parsed.searchParams.set('checkout', `${y2}${m2}${d2}`);
    parsed.searchParams.set('roomString', `1-${n}-0`);
    return parsed.toString();
  }

  if (key.includes('ixigo') || host.includes('ixigo.com')) {
    parsed.searchParams.set('checkinDate', `${d1}${m1}${y1}`);
    parsed.searchParams.set('checkoutDate', `${d2}${m2}${y2}`);
    parsed.searchParams.set('adultCount', String(n));
    parsed.searchParams.set('roomCount', '1');
    parsed.searchParams.set('childCount', '0');
    return parsed.toString();
  }

  return trimmedUrl;
}
