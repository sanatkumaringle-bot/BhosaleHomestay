import type {
  PublicSettings,
  RawRoomRow,
  Review,
  Room,
  UnavailableSlot,
} from '../../src/shared/types.js';
import { normalizeRoomRow, parseBoolean, parseNumber } from '../../src/shared/validation.js';
import { demoStore, FALLBACK_PUBLIC_SETTINGS, FALLBACK_ROOMS } from './demoStore.js';
import { getEnvValue, getMissingEnvVars, isDemoMode, PUBLIC_REQUIRED_ENV_VARS } from './env.js';

export class AppsScriptError extends Error {
  isConflict: boolean;
  statusCode: number;
  reasonCode: string;
  missing?: string[];

  constructor(
    message: string,
    statusCode = 502,
    isConflict = false,
    reasonCode = 'SHEET_ERROR',
    missing?: string[],
  ) {
    super(message);
    this.name = 'AppsScriptError';
    this.statusCode = statusCode;
    this.isConflict = isConflict;
    this.reasonCode = reasonCode;
    this.missing = missing;
  }
}

interface AppsScriptResponse<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

const APPS_SCRIPT_TIMEOUT_MS = 8_000;

function logSheetFailure(action: string, reasonCode: string): void {
  // Never log secrets, URLs with query params, or credentials.
  console.log(`[Sheets] ${action} (${reasonCode})`);
}

/**
 * Low-level fetch wrapper for Google Apps Script:
 * - redirect: 'follow' (Apps Script replies with 302)
 * - POST bodies sent as JSON string with Content-Type: text/plain;charset=utf-8
 * - 8-second timeout, automatic 1x retry on network/timeout failure
 * - Logs concise reason code without secrets on failure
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
        const code =
          res.status === 401 || res.status === 403
            ? 'SHEET_UNAUTHORIZED'
            : `SHEET_HTTP_${res.status}`;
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

      if (parsed.data !== undefined) {
        return parsed.data as T;
      }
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
        throw err; // Application-level error — do not retry
      }
      lastError = err;
      lastReason =
        err instanceof Error && err.name === 'AbortError' ? 'SHEET_TIMEOUT' : 'SHEET_NETWORK_ERROR';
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

function requirePublicSheetEnv(): { url: string; secret: string } {
  const missing = getMissingEnvVars(PUBLIC_REQUIRED_ENV_VARS);
  if (missing.length > 0) {
    throw new AppsScriptError(
      'Server environment variables are not configured.',
      500,
      false,
      'NOT_CONFIGURED',
      missing,
    );
  }
  return {
    url: getEnvValue('APPS_SCRIPT_URL'),
    secret: getEnvValue('API_SECRET'),
  };
}

function requireAdminSheetEnv(): { url: string; secret: string } {
  const missing = getMissingEnvVars(['APPS_SCRIPT_URL', 'ADMIN_SECRET']);
  if (missing.length > 0) {
    throw new AppsScriptError(
      'Server environment variables are not configured.',
      500,
      false,
      'NOT_CONFIGURED',
      missing,
    );
  }
  return {
    url: getEnvValue('APPS_SCRIPT_URL'),
    secret: getEnvValue('ADMIN_SECRET'),
  };
}

async function fetchPublicAction<T>(
  action: 'rooms' | 'settings' | 'reviews' | 'unavailable',
  transform: (raw: unknown) => T,
): Promise<T> {
  const { url: baseUrl, secret } = requirePublicSheetEnv();
  const url = `${baseUrl}?action=${encodeURIComponent(action)}&secret=${encodeURIComponent(secret)}`;
  const raw = await callAppsScript<unknown>('GET', url, `public:${action}`);
  return transform(raw);
}

export async function getPublicRooms() {
  if (isDemoMode()) {
    return { data: demoStore.getActiveRooms(), stale: false, demoMode: true };
  }
  requirePublicSheetEnv();
  try {
    const rooms = await fetchPublicAction('rooms', (raw) => {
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
    return { data: rooms, stale: false, demoMode: false };
  } catch (err) {
    if (err instanceof AppsScriptError && err.reasonCode === 'NOT_CONFIGURED') throw err;
    return {
      data: FALLBACK_ROOMS,
      stale: true,
      notice: 'Showing standard rooms. Final prices confirmed by host.',
      demoMode: false,
    };
  }
}

export async function getPublicSettings() {
  if (isDemoMode()) {
    return { data: demoStore.getPublicSettings(), stale: false, demoMode: true };
  }
  requirePublicSheetEnv();
  try {
    const data = await fetchPublicAction('settings', normalizeSettingsObject);
    return { data, stale: false, demoMode: false };
  } catch (err) {
    if (err instanceof AppsScriptError && err.reasonCode === 'NOT_CONFIGURED') throw err;
    return {
      data: FALLBACK_PUBLIC_SETTINGS,
      stale: true,
      notice: 'Live booking sheet is currently unreachable. Showing last known homestay information.',
      demoMode: false,
    };
  }
}

export async function getPublicReviews() {
  if (isDemoMode()) {
    return { data: demoStore.getApprovedReviews(), stale: false, demoMode: true };
  }
  requirePublicSheetEnv();
  try {
    const data = await fetchPublicAction('reviews', normalizeReviews);
    return { data, stale: false, demoMode: false };
  } catch (err) {
    if (err instanceof AppsScriptError && err.reasonCode === 'NOT_CONFIGURED') throw err;
    return {
      data: [] as Review[],
      stale: true,
      notice: 'Live booking sheet is currently unreachable. Showing last known homestay information.',
      demoMode: false,
    };
  }
}

export async function getPublicUnavailable() {
  if (isDemoMode()) {
    return { data: demoStore.getUnavailableFromToday(), stale: false, demoMode: true };
  }
  requirePublicSheetEnv();
  try {
    const data = await fetchPublicAction('unavailable', normalizeUnavailable);
    return { data, stale: false, demoMode: false };
  } catch (err) {
    if (err instanceof AppsScriptError && err.reasonCode === 'NOT_CONFIGURED') throw err;
    return {
      data: [] as UnavailableSlot[],
      stale: true,
      notice: 'Live booking sheet is currently unreachable. Showing last known homestay information.',
      demoMode: false,
    };
  }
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

  const { url, secret } = requirePublicSheetEnv();
  return callAppsScript<{ inquiryId: string }>('POST', url, 'public:addInquiry', {
    action: 'addInquiry',
    secret,
    ...payload,
  });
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
  const { url, secret } = requirePublicSheetEnv();
  return callAppsScript<{ reviewId: string }>('POST', url, 'public:addReview', {
    action: 'addReview',
    secret,
    ...payload,
  });
}

// --- Admin Apps Script Calls (Never cached; always pass user identity) ---

export async function adminListSheet<T>(sheet: string, user: string): Promise<T[]> {
  if (isDemoMode()) {
    return demoStore.adminList(sheet) as T[];
  }
  const { url, secret } = requireAdminSheetEnv();
  const data = await callAppsScript<T[]>('POST', url, `adminList:${sheet}`, {
    action: 'adminList',
    secret,
    user,
    sheet,
  });
  return Array.isArray(data) ? data : [];
}

export async function adminAppendSheet<T>(
  sheet: string,
  row: Record<string, unknown>,
  user: string,
): Promise<T> {
  if (isDemoMode()) {
    try {
      return demoStore.adminAppend(sheet, row, user) as T;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save record.';
      const isConflict = msg.toUpperCase().startsWith('CONFLICT');
      throw new AppsScriptError(msg, isConflict ? 409 : 400, isConflict);
    }
  }
  const { url, secret } = requireAdminSheetEnv();
  return callAppsScript<T>('POST', url, `adminAppend:${sheet}`, {
    action: 'adminAppend',
    secret,
    user,
    sheet,
    row,
  });
}

export async function adminUpdateSheet<T>(
  sheet: string,
  id: string,
  fields: Record<string, unknown>,
  user: string,
  expectedLastUpdated?: string,
): Promise<T> {
  if (isDemoMode()) {
    try {
      return demoStore.adminUpdate(sheet, id, fields, user, expectedLastUpdated) as T;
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
  const { url, secret } = requireAdminSheetEnv();
  return callAppsScript<T>('POST', url, `adminUpdate:${sheet}`, {
    action: 'adminUpdate',
    secret,
    user,
    sheet,
    id,
    fields,
    ...(expectedLastUpdated ? { expectedLastUpdated } : {}),
  });
}

export async function adminDeleteSheet(
  sheet: 'BlockedDates',
  match: Record<string, string>,
  user: string,
): Promise<unknown> {
  if (isDemoMode()) {
    try {
      return demoStore.adminDelete(sheet, match, user);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete record.';
      throw new AppsScriptError(msg, 400);
    }
  }
  const { url, secret } = requireAdminSheetEnv();
  return callAppsScript<unknown>('POST', url, `adminDelete:${sheet}`, {
    action: 'adminDelete',
    secret,
    user,
    sheet,
    match,
  });
}
