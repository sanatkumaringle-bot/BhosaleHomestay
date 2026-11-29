import 'dotenv/config';
import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import type { SessionUser } from '../src/shared/types';
import { isDemoMode } from './appsScript';

const COOKIE_NAME = 'bhs_admin_session';
const DEFAULT_INACTIVITY_MS = 12 * 60 * 60 * 1000; // 12 hours of inactivity
const KEEP_SIGNED_IN_MS = 30 * 24 * 60 * 60 * 1000; // 30 days when "Keep me signed in" is checked

const REQUIRED_ADMIN_ENV_VARS = [
  'ADMIN_USERNAME',
  'ADMIN_PASSWORD',
  'SESSION_SECRET',
  'API_SECRET',
  'ADMIN_SECRET',
] as const;

// Brute-force protection windows
const IP_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const IP_MAX_FAILS = 5;
const IP_BLOCK_MS = 15 * 60 * 1000; // 15 minutes

const GLOBAL_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const GLOBAL_MAX_FAILS = 20;
const GLOBAL_BLOCK_MS = 5 * 60 * 1000; // 5 minutes

const FAILED_ATTEMPT_DELAY_MS = 1000; // 1 second delay on every failed login

interface IpAttemptRecord {
  failures: number[];
  blockedUntil: number;
}

const ipAttempts = new Map<string, IpAttemptRecord>();
let globalFailures: number[] = [];
let globalBlockedUntil = 0;

// Read SESSION_SECRET once at start-up so signing & verification stay identical across all routes
const STARTUP_SESSION_SECRET = process.env.SESSION_SECRET?.trim() || '';
// Ephemeral fallback key used ONLY in DEMO_MODE when SESSION_SECRET is unset
const DEMO_EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  if (STARTUP_SESSION_SECRET) return STARTUP_SESSION_SECRET;
  if (isDemoMode()) return DEMO_EPHEMERAL_SECRET;
  return '';
}

/** Returns ONLY the missing environment variable NAMES (never their values) */
export function getMissingAdminEnvVars(): string[] {
  return REQUIRED_ADMIN_ENV_VARS.filter((name) => {
    if (name === 'SESSION_SECRET') {
      return STARTUP_SESSION_SECRET.length === 0;
    }
    const val = process.env[name];
    return typeof val !== 'string' || val.trim().length === 0;
  });
}

/** Constant-time equality using SHA-256 digests so lengths/timing never leak */
function constantTimeEqualDigest(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

/** Mask IPv4 or IPv6 address for safe audit logging */
export function maskIp(rawIp: string | undefined): string {
  const cleaned = String(rawIp || 'unknown')
    .replace(/^::ffff:/, '')
    .trim();
  if (cleaned.includes('.')) {
    const parts = cleaned.split('.');
    if (parts.length === 4) return `${parts[0]}.${parts[1]}.${parts[2]}.x`;
  }
  if (cleaned.includes(':')) {
    const parts = cleaned.split(':').filter(Boolean);
    if (parts.length >= 2) return `${parts[0]}:${parts[1]}::xxxx`;
  }
  return 'masked';
}

export function getClientIp(req: Request): string {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

/** Check IP and global rate limits BEFORE checking credentials */
export function checkLoginRateLimit(ip: string): { allowed: true } | { allowed: false; message: string } {
  const now = Date.now();

  if (now < globalBlockedUntil) {
    return {
      allowed: false,
      message: 'Too many attempts across all devices. Try again in 5 minutes.',
    };
  }

  const record = ipAttempts.get(ip);
  if (record && now < record.blockedUntil) {
    return {
      allowed: false,
      message: 'Too many attempts. Try again in 15 minutes.',
    };
  }

  return { allowed: true };
}

/** Record a failed login attempt, log masked IP only, and enforce per-IP & global lockouts */
export function recordFailedLogin(ip: string): { lockedMessage?: string } {
  const now = Date.now();
  console.warn(`[Auth] failed login | time=${new Date(now).toISOString()} | ip=${maskIp(ip)}`);

  // Prune & update global failures (1-hour rolling window)
  globalFailures = globalFailures.filter((t) => now - t < GLOBAL_WINDOW_MS);
  globalFailures.push(now);
  if (globalFailures.length >= GLOBAL_MAX_FAILS) {
    globalBlockedUntil = now + GLOBAL_BLOCK_MS;
    globalFailures = [];
  }

  // Prune & update per-IP failures (15-minute rolling window)
  const record = ipAttempts.get(ip) ?? { failures: [], blockedUntil: 0 };
  record.failures = record.failures.filter((t) => now - t < IP_WINDOW_MS);
  record.failures.push(now);
  if (record.failures.length >= IP_MAX_FAILS) {
    record.blockedUntil = now + IP_BLOCK_MS;
    record.failures = [];
  }
  ipAttempts.set(ip, record);

  if (now < globalBlockedUntil) {
    return { lockedMessage: 'Too many attempts across all devices. Try again in 5 minutes.' };
  }
  if (now < record.blockedUntil) {
    return { lockedMessage: 'Too many attempts. Try again in 15 minutes.' };
  }
  return {};
}

export function clearIpFailures(ip: string): void {
  ipAttempts.delete(ip);
}

/** Constant-time credential verification: ID case-insensitive & trimmed; password exact */
export async function verifyPasswordAdminLogin(
  rawUsername: string,
  rawPassword: string,
  ip: string,
): Promise<SessionUser> {
  const missing = getMissingAdminEnvVars();
  if (missing.length > 0) {
    const err = new Error('Admin login is not configured on the server.');
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }

  const limit = checkLoginRateLimit(ip);
  if (!limit.allowed) {
    const err = new Error(limit.message);
    (err as Error & { statusCode?: number }).statusCode = 429;
    throw err;
  }

  const expectedUsername = process.env.ADMIN_USERNAME!.trim();
  const expectedPassword = process.env.ADMIN_PASSWORD!;

  const normalizedInputId = rawUsername.trim().toLowerCase();
  const normalizedExpectedId = expectedUsername.toLowerCase();

  // Always evaluate both digests without short-circuiting
  const idMatch = constantTimeEqualDigest(normalizedInputId, normalizedExpectedId);
  const passwordMatch = constantTimeEqualDigest(rawPassword, expectedPassword);

  if (!idMatch || !passwordMatch) {
    const { lockedMessage } = recordFailedLogin(ip);
    await new Promise((resolve) => setTimeout(resolve, FAILED_ATTEMPT_DELAY_MS));

    if (lockedMessage) {
      const err = new Error(lockedMessage);
      (err as Error & { statusCode?: number }).statusCode = 429;
      throw err;
    }

    const err = new Error('Incorrect ID or password.');
    (err as Error & { statusCode?: number }).statusCode = 401;
    throw err;
  }

  clearIpFailures(ip);
  return {
    username: expectedUsername,
    role: 'Owner',
    name: expectedUsername,
  };
}

/** Demo Mode login ONLY allowed when DEMO_MODE=true (single Owner account) */
export async function verifyDemoAdminLogin(): Promise<SessionUser> {
  if (!isDemoMode()) {
    const err = new Error('Demo login is disabled.');
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }
  const username = process.env.ADMIN_USERNAME?.trim() || 'susmej';
  return {
    username,
    role: 'Owner',
    name: `${username} (Demo)`,
  };
}

interface SessionPayload {
  username: string;
  role: 'Owner';
  name?: string;
  keepSignedIn: boolean;
  iat: number;
  exp: number;
  lastActivity: number;
}

function signPayload(payload: SessionPayload): string | null {
  const secret = getSessionSecret();
  if (!secret) return null;
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  const secret = getSessionSecret();
  if (!secret || !token || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;

  const expected = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    const now = Date.now();
    if (!parsed.username || parsed.role !== 'Owner') return null;
    if (now > parsed.exp) return null;

    const inactivityCap = parsed.keepSignedIn ? KEEP_SIGNED_IN_MS : DEFAULT_INACTIVITY_MS;
    if (now - parsed.lastActivity > inactivityCap) return null;
    return parsed;
  } catch {
    return null;
  }
}

function isHttpsRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const origin = String(req.headers.origin || '').toLowerCase();
  return req.secure || req.protocol === 'https' || proto === 'https' || origin.startsWith('https://');
}

function isEmbeddedIframeRequest(req: Request): boolean {
  return (
    req.headers['x-embedded-context'] === '1' ||
    req.headers['sec-fetch-dest'] === 'iframe' ||
    req.headers['sec-fetch-site'] === 'cross-site'
  );
}

function getSessionCookieOptions(req: Request, maxAge?: number) {
  const isHttps = isHttpsRequest(req);
  const usePartitionedIframeCookie = isHttps && isEmbeddedIframeRequest(req);

  const base = usePartitionedIframeCookie
    ? {
        httpOnly: true,
        secure: true,
        sameSite: 'none' as const,
        partitioned: true,
        path: '/',
      }
    : {
        httpOnly: true,
        secure: isHttps,
        sameSite: 'lax' as const,
        path: '/',
      };

  return maxAge !== undefined
    ? { ...base, maxAge, expires: new Date(Date.now() + maxAge) }
    : base;
}

export function setSessionCookie(
  req: Request,
  res: Response,
  user: SessionUser,
  keepSignedIn: boolean,
  existingIat?: number,
): boolean {
  const now = Date.now();
  const ttlMs = keepSignedIn ? KEEP_SIGNED_IN_MS : DEFAULT_INACTIVITY_MS;
  const payload: SessionPayload = {
    username: user.username,
    role: 'Owner',
    name: user.name,
    keepSignedIn,
    iat: existingIat ?? now,
    exp: now + ttlMs,
    lastActivity: now,
  };
  const token = signPayload(payload);
  if (!token) return false;

  res.cookie(COOKIE_NAME, token, getSessionCookieOptions(req, ttlMs));
  return true;
}

export function clearSessionCookie(req: Request, res: Response): void {
  res.clearCookie(COOKIE_NAME, getSessionCookieOptions(req));
}

export interface AuthenticatedRequest extends Request {
  adminUser?: SessionUser;
}

/** Express middleware: verifies signed HTTP-only cookie and slides inactivity expiry */
export function requireAdminAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const token = req.cookies?.[COOKIE_NAME];
  const payload = verifyToken(token);
  if (!payload) {
    if (token) {
      clearSessionCookie(req, res);
    }
    res.status(401).json({ ok: false, error: 'Please sign in to continue.' });
    return;
  }

  req.adminUser = {
    username: payload.username,
    role: 'Owner',
    name: payload.name,
  };

  // Slide inactivity expiry at most once per minute to avoid redundant Set-Cookie churn
  if (Date.now() - payload.lastActivity > 60_000) {
    setSessionCookie(req, res, req.adminUser, payload.keepSignedIn, payload.iat);
  }
  next();
}

/** Express middleware: CSRF protection requiring X-Requested-With header on admin POSTs */
export function requireCsrfHeader(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  const header = req.headers['x-requested-with'];
  if (!header) {
    res.status(403).json({ ok: false, error: 'Missing required security header.' });
    return;
  }
  next();
}
