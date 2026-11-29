import type { PublicSettings, RawRoomRow, Review, Room, UnavailableSlot } from '../src/shared/types';
import { normalizeRoomRow, parseBoolean, parseNumber } from '../src/shared/validation';
import { demoStore, FALLBACK_PUBLIC_SETTINGS, FALLBACK_ROOMS } from './demoStore';

const DEFAULT_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbzQn5Gl15HoHdeGyRWcw0zNlVUqboeoYd3iQnlhkWlSd0C3YHkaJrruaK4Gkwv2ZrfiQg/exec';

export function isDemoMode(): boolean {
  return process.env.DEMO_MODE === 'true';
}

function getAppsScriptUrl(): string {
  return process.env.APPS_SCRIPT_URL?.trim() || DEFAULT_APPS_SCRIPT_URL;
}

function getApiSecret(): string {
  return process.env.API_SECRET?.trim() || '';
}

function getAdminSecret(): string {
  return process.env.ADMIN_SECRET?.trim() || '';
}

export class AppsScriptError extends Error {
  isConflict: boolean;
  statusCode: number;
  reasonCode: string;
  constructor(message: string, statusCode = 502, isConflict = false, reasonCode = 'SHEET_ERROR') {
    super(message);
    this.name = 'AppsScriptError';
    this.statusCode = statusCode;
    this.isConflict = isConflict;
    this.reasonCode = reasonCode;
  }
}

interface AppsScriptResponse<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

const APPS_SCRIPT_TIMEOUT_MS = 8_000;

const lastLoggedReasonByAction = new Map<string, string>();

function logSheetFailure(action: string, reasonCode: string): void {
  // Never log secrets, URLs with query params, or credentials.
  // Deduplicate repeated background-poll notices and log to stdout so graceful
  // fallbacks (e.g., an empty Rooms tab) do not emit repeated stderr errors.
  if (lastLoggedReasonByAction.get(action) === reasonCode) return;
  lastLoggedReasonByAction.set(action, reasonCode);
  console.log(`[Sheets] ${action} fallback (${reasonCode})`);
}

function clearSheetFailureState(action: string): void {
  lastLoggedReasonByAction.delete(action);
}

/**
 * Low-level fetch wrapper for Google Apps Script:
 * - redirect: 'follow' (Apps Script replies with 302)
 * - POST bodies sent as JSON string with Content-Type: text/plain;charset=utf-8
 * - 8-second timeout, automatic 1x retry on network/timeout failure
 * - Logs concise reason code without secrets on any failure
 */
async function callAppsScript<T>(
  method: 'GET' | 'POST',
  url: string,
  actionLabel: string,
  body?: Record<string, unknown>,
): Promise<T> {
  let lastReason = 'SHEET_NETWORK_ERROR';
  let lastError: unknown;

  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), APPS_SCRIPT_TIMEOUT_MS);

    try {
      const res = await fetch(url, {
        method,
        redirect: 'follow',
        signal: controller.signal,
        headers:
          method === 'POST'
            ? { 'Content-Type': 'text/plain;charset=utf-8' }
            : undefined,
        body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
      });

      clearTimeout(timer);

      if (!res.ok) {
        const code = res.status === 401 || res.status === 403 ? 'SHEET_UNAUTHORIZED' : `SHEET_HTTP_${res.status}`;
        logSheetFailure(actionLabel, code);
        throw new AppsScriptError(
          'Could not reach the Sheet right now. Please try again.',
          502,
          false,
          code,
        );
      }

      const text = await res.text();
      let parsed: AppsScriptResponse<T>;
      try {
        parsed = JSON.parse(text) as AppsScriptResponse<T>;
      } catch {
        logSheetFailure(actionLabel, 'SHEET_PARSE_ERROR');
        throw new AppsScriptError(
          'Received an unexpected response from the Sheet.',
          502,
          false,
          'SHEET_PARSE_ERROR',
        );
      }

      if (!parsed.ok) {
        const rawErr = String(parsed.error || 'Operation failed.');
        if (rawErr.toUpperCase().startsWith('CONFLICT')) {
          logSheetFailure(actionLabel, 'SHEET_CONFLICT');
          throw new AppsScriptError(
            'Someone else changed this record. Reloading the latest details so you can retry.',
            409,
            true,
            'SHEET_CONFLICT',
          );
        }
        if (rawErr.toLowerCase().includes('unauthorized')) {
          logSheetFailure(actionLabel, 'SHEET_UNAUTHORIZED');
          throw new AppsScriptError(
            'Sheet authentication failed. Check server secrets.',
            502,
            false,
            'SHEET_UNAUTHORIZED',
          );
        }
        logSheetFailure(actionLabel, 'SHEET_ERROR');
        throw new AppsScriptError(rawErr, 400, false, 'SHEET_ERROR');
      }

      if (!actionLabel.startsWith('public:')) {
        clearSheetFailureState(actionLabel);
      }
      if (parsed.data !== undefined) {
        return parsed.data as T;
      }
      // Fallback if Apps Script returns a named collection key instead of `data`
      const record = parsed as unknown as Record<string, unknown>;
      for (const altKey of ['rooms', 'settings', 'reviews', 'unavailable', 'rows', 'items']) {
        if (record[altKey] !== undefined) {
          return record[altKey] as T;
        }
      }
      return parsed.data as T;
    } catch (err) {
      clearTimeout(timer);
      if (err instanceof AppsScriptError) {
        throw err; // Application-level error from Apps Script — do not retry
      }
      lastError = err;
      lastReason =
        err instanceof Error && err.name === 'AbortError' ? 'SHEET_TIMEOUT' : 'SHEET_NETWORK_ERROR';
      // Retry once on network / timeout failure
    }
  }

  logSheetFailure(actionLabel, lastReason);
  throw new AppsScriptError(
    lastError instanceof Error && lastError.name === 'AbortError'
      ? 'The Sheet took too long to respond. Please try again.'
      : 'Could not reach the Sheet right now. Please try again.',
    503,
    false,
    lastReason,
  );
}

// --- 50-second Background-Refreshed Stale-While-Revalidate Cache for Public GETs ---
interface CacheEntry<T> {
  data: T;
  fetchedAt: number;
}

const CACHE_TTL_MS = 50_000;
const COLD_WAIT_CAP_MS = 7_500;

const publicCache: {
  rooms?: CacheEntry<Room[]>;
  settings?: CacheEntry<PublicSettings>;
  reviews?: CacheEntry<Review[]>;
  unavailable?: CacheEntry<UnavailableSlot[]>;
} = {};

const inFlightPublic: Partial<Record<keyof typeof publicCache, Promise<void>>> = {};
let warmerTimer: ReturnType<typeof setInterval> | null = null;

function normalizeSettingsObject(raw: unknown): PublicSettings {
  const obj: Record<string, string> = {};
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>;
        const rawKey = rec.Key ?? rec.key ?? rec.KEY;
        const rawVal = rec.Value ?? rec.value ?? rec.VALUE;
        const k = String(rawKey || '').trim().toLowerCase();
        const v = String(rawVal ?? '');
        if (k) obj[k] = v;
      }
    }
  } else if (raw && typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      obj[k.trim().toLowerCase()] = String(v ?? '');
    }
  }

  return {
    phone: obj.phone ?? '',
    whatsapp: obj.whatsapp ?? '',
    email: obj.email ?? '',
    address: obj.address ?? '',
    checkin_time: obj.checkin_time || '12:00 PM',
    checkout_time: obj.checkout_time || '10:00 AM',
    about: obj.about ?? '',
    cancellation_policy:
      obj.cancellation_policy || FALLBACK_PUBLIC_SETTINGS.cancellation_policy,
    rating: obj.rating || '4.2',
    rating_count: obj.rating_count || '23',
    show_menu: parseBoolean(obj.show_menu, false),
  };
}

function normalizeReviews(raw: unknown): Review[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((r) => {
      const row = r as Record<string, unknown>;
      return {
        ReviewID: String(row.ReviewID || ''),
        CreatedAt: String(row.CreatedAt || ''),
        Name: String(row.Name || ''),
        City: String(row.City || ''),
        StayMonth: String(row.StayMonth || ''),
        Rating: parseNumber(row.Rating, 5),
        Text: String(row.Text || ''),
        Status: String(row.Status || 'Approved') as Review['Status'],
      };
    })
    .filter((r) => r.Status === 'Approved');
}

function normalizeUnavailable(raw: unknown): UnavailableSlot[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      const row = item as Record<string, unknown>;
      return {
        date: String(row.date || row.Date || '').trim(),
        roomId: String(row.roomId || row.RoomID || '').trim(),
      };
    })
    .filter((s) => Boolean(s.date && s.roomId));
}

async function fetchPublicAction<T>(
  action: 'rooms' | 'settings' | 'reviews' | 'unavailable',
  transform: (raw: unknown) => T,
): Promise<T> {
  const secret = getApiSecret();
  if (!secret) {
    logSheetFailure(`public:${action}`, 'SHEET_NO_SECRET');
    throw new AppsScriptError(
      'API_SECRET is not configured on the server.',
      503,
      false,
      'SHEET_NO_SECRET',
    );
  }
  const url = `${getAppsScriptUrl()}?action=${encodeURIComponent(action)}&secret=${encodeURIComponent(secret)}`;
  const raw = await callAppsScript<unknown>('GET', url, `public:${action}`);
  const result = transform(raw);
  clearSheetFailureState(`public:${action}`);
  return result;
}

function extractArrayPayload(raw: unknown): unknown[] | null {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === 'object') {
    const rec = raw as Record<string, unknown>;
    for (const key of ['rooms', 'rows', 'items', 'data']) {
      if (Array.isArray(rec[key])) return rec[key] as unknown[];
    }
  }
  return null;
}

function fetchRoomsLive(): Promise<Room[]> {
  return fetchPublicAction('rooms', (raw) => {
    const list = extractArrayPayload(raw);
    if (!list) {
      logSheetFailure('public:rooms', 'SHEET_EMPTY');
      throw new AppsScriptError('Rooms list from Sheet is empty.', 502, false, 'SHEET_EMPTY');
    }
    const activeRooms = (list as RawRoomRow[])
      .map(normalizeRoomRow)
      .filter((r) => Boolean(r.RoomID || r.RoomNumber || r.Name) && r.Active)
      .sort((a, b) => a.SortOrder - b.SortOrder);
    if (activeRooms.length === 0) {
      logSheetFailure('public:rooms', 'SHEET_EMPTY');
      throw new AppsScriptError('No active rooms found in Sheet.', 502, false, 'SHEET_EMPTY');
    }
    return activeRooms;
  });
}

function fetchSettingsLive(): Promise<PublicSettings> {
  return fetchPublicAction('settings', normalizeSettingsObject);
}

function fetchReviewsLive(): Promise<Review[]> {
  return fetchPublicAction('reviews', normalizeReviews);
}

function fetchUnavailableLive(): Promise<UnavailableSlot[]> {
  return fetchPublicAction('unavailable', normalizeUnavailable);
}

function triggerBackgroundRefresh<K extends keyof typeof publicCache>(
  key: K,
  fetcher: () => Promise<NonNullable<(typeof publicCache)[K]>['data']>,
): Promise<void> {
  const existingPromise = inFlightPublic[key];
  if (existingPromise) return existingPromise;

  const p = fetcher()
    .then((fresh) => {
      (publicCache[key] as CacheEntry<typeof fresh>) = {
        data: fresh,
        fetchedAt: Date.now(),
      };
    })
    .catch(() => {
      // Failure reason already logged concisely by fetchPublicAction / callAppsScript
    })
    .finally(() => {
      delete inFlightPublic[key];
    });

  inFlightPublic[key] = p;
  return p;
}

export function refreshAllPublicCaches(): void {
  if (isDemoMode()) return;
  void triggerBackgroundRefresh('rooms', fetchRoomsLive);
  void triggerBackgroundRefresh('settings', fetchSettingsLive);
  void triggerBackgroundRefresh('reviews', fetchReviewsLive);
  void triggerBackgroundRefresh('unavailable', fetchUnavailableLive);
}

export function startPublicCacheWarmer(): void {
  if (isDemoMode()) return;
  // Fetch immediately on server start so visitors get instant in-memory responses
  refreshAllPublicCaches();

  if (warmerTimer) return;
  warmerTimer = setInterval(() => {
    refreshAllPublicCaches();
  }, CACHE_TTL_MS);
  warmerTimer.unref?.();
}

export function clearPublicCache(): void {
  delete publicCache.rooms;
  delete publicCache.settings;
  delete publicCache.reviews;
  delete publicCache.unavailable;
  // Re-warm immediately in the background after admin writes
  refreshAllPublicCaches();
}

async function getCachedPublic<K extends keyof typeof publicCache>(
  key: K,
  fetcher: () => Promise<NonNullable<(typeof publicCache)[K]>['data']>,
  fallback: NonNullable<(typeof publicCache)[K]>['data'],
  fallbackNotice: string,
): Promise<{
  data: NonNullable<(typeof publicCache)[K]>['data'];
  stale: boolean;
  notice?: string;
}> {
  const existing = publicCache[key] as CacheEntry<NonNullable<(typeof publicCache)[K]>['data']> | undefined;
  const now = Date.now();

  // Always serve cached copy immediately (stale-while-revalidate)
  if (existing) {
    if (now - existing.fetchedAt >= CACHE_TTL_MS) {
      void triggerBackgroundRefresh(key, fetcher);
    }
    return { data: existing.data, stale: false };
  }

  // Cold miss: join in-flight warm fetch with a strict cap so no visitor ever waits > 8s
  const pending = triggerBackgroundRefresh(key, fetcher);
  await Promise.race([
    pending,
    new Promise<void>((resolve) => setTimeout(resolve, COLD_WAIT_CAP_MS)),
  ]);

  const warmed = publicCache[key] as CacheEntry<NonNullable<(typeof publicCache)[K]>['data']> | undefined;
  if (warmed) {
    return { data: warmed.data, stale: false };
  }

  return {
    data: fallback,
    stale: true,
    notice: fallbackNotice,
  };
}

export async function getPublicRooms() {
  if (isDemoMode()) {
    return { data: demoStore.getActiveRooms(), stale: false, demoMode: true };
  }
  const result = await getCachedPublic(
    'rooms',
    fetchRoomsLive,
    FALLBACK_ROOMS,
    'Showing standard rooms. Final prices confirmed by host.',
  );
  return { ...result, demoMode: false };
}

export async function getPublicSettings() {
  if (isDemoMode()) {
    return { data: demoStore.getPublicSettings(), stale: false, demoMode: true };
  }
  const result = await getCachedPublic(
    'settings',
    fetchSettingsLive,
    FALLBACK_PUBLIC_SETTINGS,
    'Live booking sheet is currently unreachable. Showing last known homestay information.',
  );
  return { ...result, demoMode: false };
}

export async function getPublicReviews() {
  if (isDemoMode()) {
    return { data: demoStore.getApprovedReviews(), stale: false, demoMode: true };
  }
  const result = await getCachedPublic(
    'reviews',
    fetchReviewsLive,
    [],
    'Live booking sheet is currently unreachable. Showing last known homestay information.',
  );
  return { ...result, demoMode: false };
}

export async function getPublicUnavailable() {
  if (isDemoMode()) {
    return { data: demoStore.getUnavailableFromToday(), stale: false, demoMode: true };
  }
  const result = await getCachedPublic(
    'unavailable',
    fetchUnavailableLive,
    [],
    'Live booking sheet is currently unreachable. Showing last known homestay information.',
  );
  return { ...result, demoMode: false };
}

export async function submitPublicInquiry(payload: {
  name: string;
  phone: string;
  email: string;
  message: string;
  type: 'Enquiry' | 'Booking Request';
  source: 'Home search bar' | 'Book page' | 'Contact page' | 'Room page';
  room: string;
  checkIn: string;
  checkOut: string;
  guests: number;
}): Promise<{ inquiryId: string }> {
  if (isDemoMode()) {
    try {
      return demoStore.addInquiry(payload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save inquiry.';
      throw new AppsScriptError(
        msg.startsWith('CONFLICT')
          ? 'Selected dates are no longer available for this room. Please choose different dates.'
          : msg,
        msg.startsWith('CONFLICT') ? 409 : 400,
        msg.startsWith('CONFLICT'),
      );
    }
  }

  const secret = getApiSecret();
  if (!secret) {
    logSheetFailure('public:addInquiry', 'SHEET_NO_SECRET');
    throw new AppsScriptError(
      'Booking service is not yet configured. Please WhatsApp the host.',
      503,
      false,
      'SHEET_NO_SECRET',
    );
  }
  const result = await callAppsScript<{ inquiryId: string }>(
    'POST',
    getAppsScriptUrl(),
    'public:addInquiry',
    {
      action: 'addInquiry',
      secret,
      ...payload,
    },
  );
  return result;
}

export async function submitPublicReview(payload: {
  name: string;
  city: string;
  stayMonth: string;
  rating: number;
  text: string;
}): Promise<{ reviewId: string }> {
  if (isDemoMode()) {
    return demoStore.addReview(payload);
  }
  const secret = getApiSecret();
  if (!secret) {
    logSheetFailure('public:addReview', 'SHEET_NO_SECRET');
    throw new AppsScriptError(
      'Review service is not yet configured. Please try later.',
      503,
      false,
      'SHEET_NO_SECRET',
    );
  }
  return callAppsScript<{ reviewId: string }>('POST', getAppsScriptUrl(), 'public:addReview', {
    action: 'addReview',
    secret,
    ...payload,
  });
}

// --- Admin Apps Script Calls (Never cached; always pass user email; clear public cache on writes) ---

export async function adminListSheet<T>(sheet: string, userEmail: string): Promise<T[]> {
  if (isDemoMode()) {
    return demoStore.adminList(sheet) as T[];
  }
  const secret = getAdminSecret();
  if (!secret) {
    logSheetFailure(`adminList:${sheet}`, 'SHEET_NO_SECRET');
    throw new AppsScriptError(
      'ADMIN_SECRET is not configured on the server.',
      503,
      false,
      'SHEET_NO_SECRET',
    );
  }
  const data = await callAppsScript<T[]>('POST', getAppsScriptUrl(), `adminList:${sheet}`, {
    action: 'adminList',
    secret,
    user: userEmail,
    sheet,
  });
  return Array.isArray(data) ? data : [];
}

export async function adminAppendSheet<T>(
  sheet: string,
  row: Record<string, unknown>,
  userEmail: string,
): Promise<T> {
  if (isDemoMode()) {
    try {
      const res = demoStore.adminAppend(sheet, row, userEmail) as T;
      clearPublicCache();
      return res;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save record.';
      const isConflict = msg.toUpperCase().startsWith('CONFLICT');
      throw new AppsScriptError(msg, isConflict ? 409 : 400, isConflict);
    }
  }
  const secret = getAdminSecret();
  if (!secret) {
    logSheetFailure(`adminAppend:${sheet}`, 'SHEET_NO_SECRET');
    throw new AppsScriptError(
      'ADMIN_SECRET is not configured on the server.',
      503,
      false,
      'SHEET_NO_SECRET',
    );
  }
  const res = await callAppsScript<T>('POST', getAppsScriptUrl(), `adminAppend:${sheet}`, {
    action: 'adminAppend',
    secret,
    user: userEmail,
    sheet,
    row,
  });
  clearPublicCache();
  return res;
}

export async function adminUpdateSheet<T>(
  sheet: string,
  id: string,
  fields: Record<string, unknown>,
  userEmail: string,
  expectedLastUpdated?: string,
): Promise<T> {
  if (isDemoMode()) {
    try {
      const res = demoStore.adminUpdate(sheet, id, fields, userEmail, expectedLastUpdated) as T;
      clearPublicCache();
      return res;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update record.';
      const isConflict = msg.toUpperCase().startsWith('CONFLICT');
      throw new AppsScriptError(
        isConflict ? 'Someone else changed this record. Reloading and please retry.' : msg,
        isConflict ? 409 : 400,
        isConflict,
      );
    }
  }
  const secret = getAdminSecret();
  if (!secret) {
    logSheetFailure(`adminUpdate:${sheet}`, 'SHEET_NO_SECRET');
    throw new AppsScriptError(
      'ADMIN_SECRET is not configured on the server.',
      503,
      false,
      'SHEET_NO_SECRET',
    );
  }
  const res = await callAppsScript<T>('POST', getAppsScriptUrl(), `adminUpdate:${sheet}`, {
    action: 'adminUpdate',
    secret,
    user: userEmail,
    sheet,
    id,
    fields,
    ...(expectedLastUpdated ? { expectedLastUpdated } : {}),
  });
  clearPublicCache();
  return res;
}

export async function adminDeleteSheet(
  sheet: 'BlockedDates',
  match: Record<string, string>,
  userEmail: string,
): Promise<unknown> {
  if (isDemoMode()) {
    try {
      const res = demoStore.adminDelete(sheet, match, userEmail);
      clearPublicCache();
      return res;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete record.';
      throw new AppsScriptError(msg, 400);
    }
  }
  const secret = getAdminSecret();
  if (!secret) {
    logSheetFailure(`adminDelete:${sheet}`, 'SHEET_NO_SECRET');
    throw new AppsScriptError(
      'ADMIN_SECRET is not configured on the server.',
      503,
      false,
      'SHEET_NO_SECRET',
    );
  }
  const res = await callAppsScript<unknown>('POST', getAppsScriptUrl(), `adminDelete:${sheet}`, {
    action: 'adminDelete',
    secret,
    user: userEmail,
    sheet,
    match,
  });
  clearPublicCache();
  return res;
}
