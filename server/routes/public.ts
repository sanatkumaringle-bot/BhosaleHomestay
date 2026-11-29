import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  normalizeIndianPhone,
  parseNumber,
  validateInquiryPayload,
  validateReviewPayload,
} from '../../src/shared/validation';
import {
  AppsScriptError,
  getPublicReviews,
  getPublicRooms,
  getPublicSettings,
  getPublicUnavailable,
  isDemoMode,
  submitPublicInquiry,
  submitPublicReview,
} from '../appsScript';

export const publicRouter = Router();

// 5 form submissions per IP per hour
const formRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    ok: false,
    error: 'Too many submissions from this connection. Please wait an hour or message us on WhatsApp.',
  },
});

async function verifyTurnstileToken(token: string | undefined, ip?: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET?.trim();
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

/** Public runtime config — exposes ONLY non-secret public flags */
publicRouter.get('/config', (_req, res) => {
  res.json({
    ok: true,
    data: {
      turnstileSiteKey: process.env.TURNSTILE_SITE_KEY?.trim() || null,
      demoMode: isDemoMode(),
    },
  });
});

publicRouter.get('/rooms', async (_req, res) => {
  const result = await getPublicRooms();
  res.json({ ok: true, ...result });
});

publicRouter.get('/settings', async (_req, res) => {
  const result = await getPublicSettings();
  res.json({ ok: true, ...result });
});

publicRouter.get('/reviews', async (_req, res) => {
  const result = await getPublicReviews();
  res.json({ ok: true, ...result });
});

publicRouter.get('/unavailable', async (_req, res) => {
  const result = await getPublicUnavailable();
  res.json({ ok: true, ...result });
});

publicRouter.post('/inquiry', formRateLimiter, async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;

  // Honeypot field check (bots fill hidden fields)
  if (typeof body.website === 'string' && body.website.trim().length > 0) {
    res.status(400).json({ ok: false, error: 'Unable to process request.' });
    return;
  }

  // Minimum time-to-submit check (3 seconds)
  const formLoadedAt = parseNumber(body.formLoadedAt, 0);
  if (!formLoadedAt || Date.now() - formLoadedAt < 3000) {
    res.status(400).json({
      ok: false,
      error: 'Please take a moment to review your details before submitting.',
    });
    return;
  }

  // Optional Cloudflare Turnstile verification
  const turnstileOk = await verifyTurnstileToken(
    typeof body.turnstileToken === 'string' ? body.turnstileToken : undefined,
    req.ip,
  );
  if (!turnstileOk) {
    res.status(400).json({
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
    res.status(400).json({ ok: false, error: firstMsg, fieldErrors: check.errors });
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
    res.status(201).json({ ok: true, data: result });
  } catch (err) {
    const status = err instanceof AppsScriptError ? err.statusCode : 500;
    const message =
      err instanceof AppsScriptError
        ? err.message
        : 'Could not send your request right now. Please try again or WhatsApp us.';
    res.status(status).json({ ok: false, error: message });
  }
});

publicRouter.post('/review', formRateLimiter, async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;

  if (typeof body.website === 'string' && body.website.trim().length > 0) {
    res.status(400).json({ ok: false, error: 'Unable to process request.' });
    return;
  }

  const formLoadedAt = parseNumber(body.formLoadedAt, 0);
  if (!formLoadedAt || Date.now() - formLoadedAt < 3000) {
    res.status(400).json({
      ok: false,
      error: 'Please take a moment before submitting your review.',
    });
    return;
  }

  const turnstileOk = await verifyTurnstileToken(
    typeof body.turnstileToken === 'string' ? body.turnstileToken : undefined,
    req.ip,
  );
  if (!turnstileOk) {
    res.status(400).json({ ok: false, error: 'Verification check failed. Please try again.' });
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
    res.status(400).json({ ok: false, error: firstMsg, fieldErrors: check.errors });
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
    res.status(201).json({ ok: true, data: result });
  } catch (err) {
    const status = err instanceof AppsScriptError ? err.statusCode : 500;
    const message =
      err instanceof AppsScriptError
        ? err.message
        : 'Could not save your review right now. Please try again.';
    res.status(status).json({ ok: false, error: message });
  }
});
