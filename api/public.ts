import {
  normalizeIndianPhone,
  parseNumber,
  validateInquiryPayload,
  validateReviewPayload,
} from '../src/shared/validation.js';
import {
  AppsScriptError,
  getPublicPlatforms,
  getPublicReviews,
  getPublicRooms,
  getPublicSettings,
  getPublicUnavailable,
  submitPublicInquiry,
  submitPublicReview,
} from './_lib/appsScript.js';
import { buildNotConfiguredPayload, isDemoMode } from './_lib/env.js';
import {
  getClientIp,
  getRouteSubpath,
  readJsonBody,
  sendJson,
  withJsonHandler,
  type ApiRequest,
  type ApiResponse,
} from './_lib/http.js';
import { checkFormRateLimit } from './_lib/rateLimit.js';

const PUBLIC_CACHE_HEADER = 's-maxage=60, stale-while-revalidate=300';
const NO_STORE_HEADER = 'no-store';

async function verifyTurnstileToken(token: string | undefined, ip?: string): Promise<boolean> {
  const secret = (process.env.TURNSTILE_SECRET || '').trim();
  if (!secret) return true; // Skip captcha when TURNSTILE_SECRET is not set
  if (!token) return false;

  try {
    const formData = new URLSearchParams();
    formData.append('secret', secret);
    formData.append('response', token);
    if (ip) formData.append('remoteip', ip);

    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: formData,
    });
    const data = (await res.json()) as { success?: boolean };
    return Boolean(data.success);
  } catch {
    return false;
  }
}

function sendAppsScriptError(res: ApiResponse, err: unknown, fallbackMessage: string): void {
  if (err instanceof AppsScriptError) {
    if (err.reasonCode === 'NOT_CONFIGURED' && Array.isArray(err.missing)) {
      sendJson(res, 500, buildNotConfiguredPayload(err.missing), {
        'Cache-Control': NO_STORE_HEADER,
      });
      return;
    }
    sendJson(
      res,
      err.statusCode,
      { ok: false, error: err.message },
      { 'Cache-Control': NO_STORE_HEADER },
    );
    return;
  }
  sendJson(
    res,
    500,
    { ok: false, error: fallbackMessage },
    { 'Cache-Control': NO_STORE_HEADER },
  );
}

async function handlePublic(req: ApiRequest, res: ApiResponse): Promise<void> {
  const method = (req.method || 'GET').toUpperCase();
  const subpath = getRouteSubpath(req, '/api/public');

  // --- GET /api/public/config ---
  if (subpath === 'config') {
    if (method !== 'GET') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' }, { 'Cache-Control': NO_STORE_HEADER });
      return;
    }
    sendJson(
      res,
      200,
      {
        ok: true,
        data: {
          turnstileSiteKey: (process.env.TURNSTILE_SITE_KEY || '').trim() || null,
          demoMode: isDemoMode(),
        },
      },
      { 'Cache-Control': PUBLIC_CACHE_HEADER },
    );
    return;
  }

  // --- GET /api/public/rooms ---
  if (subpath === 'rooms') {
    if (method !== 'GET') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' }, { 'Cache-Control': NO_STORE_HEADER });
      return;
    }
    try {
      const result = await getPublicRooms();
      sendJson(res, 200, { ok: true, ...result }, { 'Cache-Control': PUBLIC_CACHE_HEADER });
    } catch (err) {
      sendAppsScriptError(res, err, 'Could not load rooms.');
    }
    return;
  }

  // --- GET /api/public/platforms ---
  if (subpath === 'platforms') {
    if (method !== 'GET') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' }, { 'Cache-Control': NO_STORE_HEADER });
      return;
    }
    try {
      const result = await getPublicPlatforms();
      sendJson(res, 200, { ok: true, ...result }, { 'Cache-Control': PUBLIC_CACHE_HEADER });
    } catch (err) {
      sendAppsScriptError(res, err, 'Could not load platforms.');
    }
    return;
  }

  // --- GET /api/public/settings ---
  if (subpath === 'settings') {
    if (method !== 'GET') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' }, { 'Cache-Control': NO_STORE_HEADER });
      return;
    }
    try {
      const result = await getPublicSettings();
      sendJson(res, 200, { ok: true, ...result }, { 'Cache-Control': PUBLIC_CACHE_HEADER });
    } catch (err) {
      sendAppsScriptError(res, err, 'Could not load settings.');
    }
    return;
  }

  // --- GET /api/public/reviews ---
  if (subpath === 'reviews') {
    if (method !== 'GET') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' }, { 'Cache-Control': NO_STORE_HEADER });
      return;
    }
    try {
      const result = await getPublicReviews();
      sendJson(res, 200, { ok: true, ...result }, { 'Cache-Control': PUBLIC_CACHE_HEADER });
    } catch (err) {
      sendAppsScriptError(res, err, 'Could not load reviews.');
    }
    return;
  }

  // --- GET /api/public/unavailable ---
  if (subpath === 'unavailable') {
    if (method !== 'GET') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' }, { 'Cache-Control': NO_STORE_HEADER });
      return;
    }
    try {
      const result = await getPublicUnavailable();
      sendJson(res, 200, { ok: true, ...result }, { 'Cache-Control': PUBLIC_CACHE_HEADER });
    } catch (err) {
      sendAppsScriptError(res, err, 'Could not load availability.');
    }
    return;
  }

  // --- POST /api/public/inquiry ---
  if (subpath === 'inquiry') {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' }, { 'Cache-Control': NO_STORE_HEADER });
      return;
    }
    res.setHeader('Cache-Control', NO_STORE_HEADER);

    const ip = getClientIp(req);
    const allowed = await checkFormRateLimit(ip);
    if (!allowed) {
      sendJson(res, 429, {
        ok: false,
        error: 'Too many submissions from this connection. Please wait an hour or message us on WhatsApp.',
      });
      return;
    }

    const body = await readJsonBody(req);

    // Honeypot check
    if (typeof body.website === 'string' && body.website.trim().length > 0) {
      sendJson(res, 400, { ok: false, error: 'Unable to process request.' });
      return;
    }

    // Minimum time-to-submit check (3 seconds)
    const formLoadedAt = parseNumber(body.formLoadedAt, 0);
    if (!formLoadedAt || Date.now() - formLoadedAt < 3000) {
      sendJson(res, 400, {
        ok: false,
        error: 'Please take a moment to review your details before submitting.',
      });
      return;
    }

    const turnstileOk = await verifyTurnstileToken(
      typeof body.turnstileToken === 'string' ? body.turnstileToken : undefined,
      ip,
    );
    if (!turnstileOk) {
      sendJson(res, 400, {
        ok: false,
        error: 'Verification check failed. Please refresh and try again.',
      });
      return;
    }

    const allowedTypes = new Set(['Enquiry', 'Booking Request']);
    const allowedSources = new Set(['Home search bar', 'Book page', 'Contact page', 'Room page']);

    const type = allowedTypes.has(String(body.type))
      ? (String(body.type) as 'Enquiry' | 'Booking Request')
      : 'Enquiry';
    const source = allowedSources.has(String(body.source))
      ? (String(body.source) as 'Home search bar' | 'Book page' | 'Contact page' | 'Room page')
      : 'Contact page';

    const check = validateInquiryPayload({
      name: String(body.name || ''),
      phone: String(body.phone || ''),
      email: String(body.email || ''),
      message: String(body.message || ''),
      type,
      source,
      room: String(body.room || ''),
      checkIn: String(body.checkIn || ''),
      checkOut: String(body.checkOut || ''),
      guests: body.guests as number | string | undefined,
    });

    if (!check.valid) {
      const firstMsg = Object.values(check.errors)[0] || 'Please check the highlighted fields.';
      sendJson(res, 400, { ok: false, error: firstMsg, fieldErrors: check.errors });
      return;
    }

    try {
      const result = await submitPublicInquiry({
        name: String(body.name).trim(),
        phone: normalizeIndianPhone(String(body.phone)),
        email: String(body.email || '').trim(),
        message: String(body.message || '').trim().slice(0, 500),
        type,
        source,
        room: String(body.room || '').trim(),
        checkIn: String(body.checkIn || '').trim(),
        checkOut: String(body.checkOut || '').trim(),
        guests: parseNumber(body.guests, 2),
      });
      sendJson(res, 201, { ok: true, data: result });
    } catch (err) {
      sendAppsScriptError(
        res,
        err,
        'Could not send your request right now. Please try again or WhatsApp us.',
      );
    }
    return;
  }

  // --- POST /api/public/review ---
  if (subpath === 'review') {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' }, { 'Cache-Control': NO_STORE_HEADER });
      return;
    }
    res.setHeader('Cache-Control', NO_STORE_HEADER);

    const ip = getClientIp(req);
    const allowed = await checkFormRateLimit(ip);
    if (!allowed) {
      sendJson(res, 429, {
        ok: false,
        error: 'Too many submissions from this connection. Please wait an hour or message us on WhatsApp.',
      });
      return;
    }

    const body = await readJsonBody(req);

    if (typeof body.website === 'string' && body.website.trim().length > 0) {
      sendJson(res, 400, { ok: false, error: 'Unable to process request.' });
      return;
    }

    const formLoadedAt = parseNumber(body.formLoadedAt, 0);
    if (!formLoadedAt || Date.now() - formLoadedAt < 3000) {
      sendJson(res, 400, {
        ok: false,
        error: 'Please take a moment before submitting your review.',
      });
      return;
    }

    const turnstileOk = await verifyTurnstileToken(
      typeof body.turnstileToken === 'string' ? body.turnstileToken : undefined,
      ip,
    );
    if (!turnstileOk) {
      sendJson(res, 400, { ok: false, error: 'Verification check failed. Please try again.' });
      return;
    }

    const check = validateReviewPayload({
      name: String(body.name || ''),
      city: String(body.city || ''),
      stayMonth: String(body.stayMonth || ''),
      rating: body.rating as number | string | undefined,
      text: String(body.text || ''),
    });

    if (!check.valid) {
      const firstMsg = Object.values(check.errors)[0] || 'Please check the form fields.';
      sendJson(res, 400, { ok: false, error: firstMsg, fieldErrors: check.errors });
      return;
    }

    try {
      const result = await submitPublicReview({
        name: String(body.name).trim(),
        city: String(body.city).trim(),
        stayMonth: String(body.stayMonth).trim(),
        rating: parseNumber(body.rating, 5),
        text: String(body.text).trim().slice(0, 500),
      });
      sendJson(res, 201, { ok: true, data: result });
    } catch (err) {
      sendAppsScriptError(res, err, 'Could not save your review right now. Please try again.');
    }
    return;
  }

  sendJson(res, 404, { ok: false, error: 'API route not found.' }, { 'Cache-Control': NO_STORE_HEADER });
}

export default withJsonHandler(handlePublic);
