import type { IncomingMessage, ServerResponse } from 'node:http';

export interface ApiRequest extends IncomingMessage {
  body?: unknown;
  query?: Record<string, unknown>;
  cookies?: Record<string, string>;
  ip?: string;
}

export interface ApiResponse extends ServerResponse {}

const MAX_BODY_BYTES = 512 * 1024; // 512 KB

export function sendJson(
  res: ApiResponse,
  statusCode: number,
  payload: unknown,
  headers?: Record<string, string>,
): void {
  if (res.writableEnded) return;
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (headers) {
    for (const [k, v] of Object.entries(headers)) {
      res.setHeader(k, v);
    }
  }
  res.end(JSON.stringify(payload));
}

export function parseUrl(req: ApiRequest): URL {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost');
  const proto = isHttpsRequest(req) ? 'https' : 'http';
  try {
    return new URL(req.url || '/', `${proto}://${host}`);
  } catch {
    return new URL('/', 'http://localhost');
  }
}

/**
 * Extracts normalized route subpath (e.g. "settings", "inquiries/update") from either:
 * 1. Vercel rewrite query param `__path` (e.g. /api/admin?__path=inquiries/update)
 * 2. Request pathname after `prefix` (e.g. /api/admin/inquiries/update or Express mount)
 */
export function getRouteSubpath(req: ApiRequest, prefix: string): string {
  const url = parseUrl(req);
  const queryPath = url.searchParams.get('__path');
  if (queryPath !== null) {
    return queryPath.replace(/^\/+|\/+$/g, '');
  }

  let pathname = url.pathname;
  const cleanPrefix = prefix.replace(/\/+$/, '');
  if (pathname === cleanPrefix) {
    return '';
  }
  if (pathname.startsWith(`${cleanPrefix}/`)) {
    pathname = pathname.slice(cleanPrefix.length + 1);
  }
  return pathname.replace(/^\/+|\/+$/g, '');
}

export function parseCookies(req: ApiRequest): Record<string, string> {
  if (req.cookies && typeof req.cookies === 'object') {
    return req.cookies;
  }
  const header = req.headers.cookie;
  const result: Record<string, string> = {};
  if (!header || typeof header !== 'string') return result;

  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

export function appendSetCookie(res: ApiResponse, cookieString: string): void {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', cookieString);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing.map(String), cookieString]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieString]);
  }
}

export async function readJsonBody(req: ApiRequest): Promise<Record<string, unknown>> {
  if (req.body !== undefined) {
    if (req.body === null) return {};
    if (typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
      return req.body as Record<string, unknown>;
    }
    const text = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body);
    if (!text.trim()) return {};
    try {
      const parsed = JSON.parse(text);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      const err = new Error('Invalid JSON request body.');
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }
  }

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;

    req.on('data', (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.length;
      if (total > MAX_BODY_BYTES) {
        const err = new Error('Request payload too large.');
        (err as Error & { statusCode?: number }).statusCode = 413;
        req.destroy();
        reject(err);
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        resolve(parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {});
      } catch {
        const err = new Error('Invalid JSON request body.');
        (err as Error & { statusCode?: number }).statusCode = 400;
        reject(err);
      }
    });

    req.on('error', (err) => reject(err));
  });
}

export function getClientIp(req: ApiRequest): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  const realIp = req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

export function isHttpsRequest(req: ApiRequest): boolean {
  if (process.env.VERCEL === '1') return true;
  const proto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const origin = String(req.headers.origin || '').toLowerCase();
  const socketEncrypted = Boolean((req.socket as { encrypted?: boolean } | undefined)?.encrypted);
  return socketEncrypted || proto === 'https' || origin.startsWith('https://');
}

export function isEmbeddedIframeRequest(req: ApiRequest): boolean {
  return (
    req.headers['x-embedded-context'] === '1' ||
    req.headers['sec-fetch-dest'] === 'iframe' ||
    req.headers['sec-fetch-site'] === 'cross-site'
  );
}

/**
 * Same-origin CORS allow-list (never wildcard '*' on authenticated endpoints).
 * Returns true if the request was already terminated (OPTIONS 204 or blocked 403).
 */
export function handleCors(req: ApiRequest, res: ApiResponse): boolean {
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.trim()) {
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').trim();
    const extraOrigins = (process.env.ALLOWED_ORIGIN || '')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean);

    const allowedHosts = new Set([`http://${host}`, `https://${host}`, ...extraOrigins]);
    if (allowedHosts.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, X-Requested-With, X-Embedded-Context',
      );
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Vary', 'Origin');
    } else {
      sendJson(res, 403, { ok: false, error: 'Cross-origin request blocked.' });
      return true;
    }
  }

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return true;
  }

  return false;
}

/**
 * Wraps any serverless handler so EVERY response — including uncaught errors —
 * is guaranteed to be JSON with Content-Type: application/json.
 */
export function withJsonHandler(
  handler: (req: ApiRequest, res: ApiResponse) => Promise<void> | void,
) {
  return async function wrappedHandler(req: ApiRequest, res: ApiResponse): Promise<void> {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    try {
      if (handleCors(req, res)) return;
      await handler(req, res);
    } catch (err) {
      if (!res.writableEnded) {
        const status = (err as { statusCode?: number })?.statusCode || 500;
        const message =
          status >= 500
            ? 'Internal server error. Please try again.'
            : err instanceof Error
              ? err.message
              : 'Request failed.';
        console.error('[API] Unhandled handler error:', status, err instanceof Error ? err.message : err);
        sendJson(res, status, { ok: false, error: message }, { 'Cache-Control': 'no-store' });
      }
    }
  };
}
