import crypto from 'node:crypto';
import type { SessionUser } from '../../src/shared/types.js';
import {
  ALL_REQUIRED_ENV_VARS,
  getEnvValue,
  getMissingEnvVars,
  getRawEnvValue,
  isDemoMode,
} from './env.js';
import {
  appendSetCookie,
  isEmbeddedIframeRequest,
  isHttpsRequest,
  parseCookies,
  type ApiRequest,
  type ApiResponse,
} from './http.js';
import {
  checkLoginRateLimit,
  clearLoginFailures,
  recordLoginFailure,
} from './rateLimit.js';

const COOKIE_NAME = 'bhs_admin_session';
const DEFAULT_INACTIVITY_MS = 12 * 60 * 60 * 1000; // 12 hours
const KEEP_SIGNED_IN_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const FAILED_ATTEMPT_DELAY_MS = 1000; // 1 second delay on failed attempts

// Ephemeral fallback signing key used ONLY when DEMO_MODE=true and SESSION_SECRET is unset
const DEMO_EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const configured = getEnvValue('SESSION_SECRET');
  if (configured) return configured;
  if (isDemoMode()) return DEMO_EPHEMERAL_SECRET;
  return '';
}

export class AuthError extends Error {
  statusCode: number;
  code?: string;
  missing?: string[];

  constructor(message: string, statusCode: number, code?: string, missing?: string[]) {
    super(message);
    this.name = 'AuthError';
    this.statusCode = statusCode;
    this.code = code;
    this.missing = missing;
  }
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

/** Constant-time credential verification: ID case-insensitive & trimmed; password exact */
export async function verifyPasswordAdminLogin(
  rawUsername: string,
  rawPassword: string,
  ip: string,
): Promise<SessionUser> {
  const missing = getMissingEnvVars(ALL_REQUIRED_ENV_VARS);
  if (missing.length > 0) {
    throw new AuthError(
      'Server environment variables are not configured.',
      500,
      'NOT_CONFIGURED',
      missing,
    );
  }

  const limit = await checkLoginRateLimit(ip);
  if (!limit.allowed) {
    throw new AuthError(limit.message, 429);
  }

  const expectedUsername = getEnvValue('ADMIN_USERNAME');
  const expectedPassword = getRawEnvValue('ADMIN_PASSWORD');

  const normalizedInputId = rawUsername.trim().toLowerCase();
  const normalizedExpectedId = expectedUsername.toLowerCase();

  // Evaluate both digests without short-circuiting
  const idMatch = constantTimeEqualDigest(normalizedInputId, normalizedExpectedId);
  const passwordMatch = constantTimeEqualDigest(rawPassword, expectedPassword);

  if (!idMatch || !passwordMatch) {
    console.warn(`[Auth] failed login | time=${new Date().toISOString()} | ip=${maskIp(ip)}`);
    const { lockedMessage } = await recordLoginFailure(ip);
    await new Promise((resolve) => setTimeout(resolve, FAILED_ATTEMPT_DELAY_MS));

    if (lockedMessage) {
      throw new AuthError(lockedMessage, 429);
    }
    throw new AuthError('Incorrect ID or password.', 401);
  }

  await clearLoginFailures(ip);
  return {
    username: expectedUsername,
    role: 'Owner',
    name: expectedUsername,
  };
}

/** Demo Mode login ONLY allowed when DEMO_MODE=true */
export async function verifyDemoAdminLogin(): Promise<SessionUser> {
  if (!isDemoMode()) {
    throw new AuthError('Demo login is disabled.', 403);
  }
  const username = getEnvValue('ADMIN_USERNAME') || 'susmej';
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

function verifyToken(token: string | undefined): SessionPayload | null {
  const secret = getSessionSecret();
  if (!secret || !token || !token.includes('.')) return null;
  const dotIdx = token.indexOf('.');
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig || sig.includes('.')) return null;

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
    if (typeof parsed.exp !== 'number' || now > parsed.exp) return null;

    const inactivityCap = parsed.keepSignedIn ? KEEP_SIGNED_IN_MS : DEFAULT_INACTIVITY_MS;
    if (typeof parsed.lastActivity !== 'number' || now - parsed.lastActivity > inactivityCap) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function serializeCookie(
  req: ApiRequest,
  value: string,
  maxAgeMs?: number,
): string {
  const isHttps = isHttpsRequest(req);
  const usePartitionedIframeCookie = isHttps && isEmbeddedIframeRequest(req);

  const parts = [`${COOKIE_NAME}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly'];

  if (usePartitionedIframeCookie) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
    if (isHttps) {
      parts.push('Secure');
    }
  }

  if (maxAgeMs !== undefined) {
    const maxAgeSec = Math.max(0, Math.floor(maxAgeMs / 1000));
    parts.push(`Max-Age=${maxAgeSec}`);
    parts.push(`Expires=${new Date(Date.now() + maxAgeMs).toUTCString()}`);
  } else {
    parts.push('Max-Age=0');
    parts.push('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
  }

  return parts.join('; ');
}

export function setSessionCookie(
  req: ApiRequest,
  res: ApiResponse,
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

  appendSetCookie(res, serializeCookie(req, token, ttlMs));
  return true;
}

export function clearSessionCookie(req: ApiRequest, res: ApiResponse): void {
  appendSetCookie(res, serializeCookie(req, '', undefined));
}

/** Verifies the signed session cookie and slides inactivity expiry when active */
export function authenticateAdminRequest(req: ApiRequest, res: ApiResponse): SessionUser | null {
  const cookies = parseCookies(req);
  const token = cookies[COOKIE_NAME];
  const payload = verifyToken(token);
  if (!payload) {
    if (token) {
      clearSessionCookie(req, res);
    }
    return null;
  }

  const user: SessionUser = {
    username: payload.username,
    role: 'Owner',
    name: payload.name,
  };

  // Slide inactivity expiry at most once per minute
  if (Date.now() - payload.lastActivity > 60_000) {
    setSessionCookie(req, res, user, payload.keepSignedIn, payload.iat);
  }
  return user;
}

/** Verifies X-Requested-With header on admin state-changing requests (CSRF protection) */
export function hasCsrfHeader(req: ApiRequest): boolean {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return true;
  }
  const header = req.headers['x-requested-with'];
  return typeof header === 'string' && header.trim().length > 0;
}
