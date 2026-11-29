/**
 * Best-effort rate limiting for serverless functions:
 * - Uses Upstash Redis REST API when UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are set
 * - Falls back automatically to per-instance in-memory counters otherwise
 */

const IP_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const IP_MAX_FAILS = 5;
const IP_BLOCK_MS = 15 * 60 * 1000; // 15 minutes

const GLOBAL_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const GLOBAL_MAX_FAILS = 20;
const GLOBAL_BLOCK_MS = 5 * 60 * 1000; // 5 minutes

const FORM_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const FORM_MAX_SUBMISSIONS = 5;

interface IpAttemptRecord {
  failures: number[];
  blockedUntil: number;
}

const ipAttempts = new Map<string, IpAttemptRecord>();
let globalFailures: number[] = [];
let globalBlockedUntil = 0;

const formSubmissions = new Map<string, number[]>();

function getUpstashConfig(): { url: string; token: string } | null {
  const url = (process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  if (!url || !token) return null;
  return { url, token };
}

async function upstashCommand(command: (string | number)[]): Promise<unknown> {
  const cfg = getUpstashConfig();
  if (!cfg) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);
  try {
    const res = await fetch(cfg.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(command),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { result?: unknown };
    return data.result ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function checkLoginRateLimit(
  ip: string,
): Promise<{ allowed: true } | { allowed: false; message: string }> {
  const cfg = getUpstashConfig();
  if (cfg) {
    try {
      const globalBlocked = await upstashCommand(['GET', 'bhs:login:global:blocked']);
      if (globalBlocked) {
        return {
          allowed: false,
          message: 'Too many attempts across all devices. Try again in 5 minutes.',
        };
      }
      const ipBlocked = await upstashCommand(['GET', `bhs:login:ip:${ip}:blocked`]);
      if (ipBlocked) {
        return {
          allowed: false,
          message: 'Too many attempts. Try again in 15 minutes.',
        };
      }
      return { allowed: true };
    } catch {
      // Fall through to in-memory limiter
    }
  }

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

export async function recordLoginFailure(ip: string): Promise<{ lockedMessage?: string }> {
  const cfg = getUpstashConfig();
  if (cfg) {
    try {
      const globalKey = 'bhs:login:global:fails';
      const gCount = Number(await upstashCommand(['INCR', globalKey])) || 0;
      if (gCount === 1) {
        await upstashCommand(['PEXPIRE', globalKey, GLOBAL_WINDOW_MS]);
      }
      if (gCount >= GLOBAL_MAX_FAILS) {
        await upstashCommand(['SET', 'bhs:login:global:blocked', '1', 'PX', GLOBAL_BLOCK_MS]);
        await upstashCommand(['DEL', globalKey]);
        return { lockedMessage: 'Too many attempts across all devices. Try again in 5 minutes.' };
      }

      const ipKey = `bhs:login:ip:${ip}:fails`;
      const ipCount = Number(await upstashCommand(['INCR', ipKey])) || 0;
      if (ipCount === 1) {
        await upstashCommand(['PEXPIRE', ipKey, IP_WINDOW_MS]);
      }
      if (ipCount >= IP_MAX_FAILS) {
        await upstashCommand(['SET', `bhs:login:ip:${ip}:blocked`, '1', 'PX', IP_BLOCK_MS]);
        await upstashCommand(['DEL', ipKey]);
        return { lockedMessage: 'Too many attempts. Try again in 15 minutes.' };
      }
      return {};
    } catch {
      // Fall through to in-memory limiter
    }
  }

  const now = Date.now();
  globalFailures = globalFailures.filter((t) => now - t < GLOBAL_WINDOW_MS);
  globalFailures.push(now);
  if (globalFailures.length >= GLOBAL_MAX_FAILS) {
    globalBlockedUntil = now + GLOBAL_BLOCK_MS;
    globalFailures = [];
  }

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

export async function clearLoginFailures(ip: string): Promise<void> {
  ipAttempts.delete(ip);
  const cfg = getUpstashConfig();
  if (cfg) {
    try {
      await upstashCommand(['DEL', `bhs:login:ip:${ip}:fails`, `bhs:login:ip:${ip}:blocked`]);
    } catch {
      // Best effort
    }
  }
}

/** Public form submission limiter (5 per IP per hour, best effort) */
export async function checkFormRateLimit(ip: string): Promise<boolean> {
  const cfg = getUpstashConfig();
  if (cfg) {
    try {
      const key = `bhs:form:ip:${ip}`;
      const count = Number(await upstashCommand(['INCR', key])) || 0;
      if (count === 1) {
        await upstashCommand(['PEXPIRE', key, FORM_WINDOW_MS]);
      }
      return count <= FORM_MAX_SUBMISSIONS;
    } catch {
      // Fall through to in-memory
    }
  }

  const now = Date.now();
  const list = (formSubmissions.get(ip) || []).filter((t) => now - t < FORM_WINDOW_MS);
  if (list.length >= FORM_MAX_SUBMISSIONS) {
    formSubmissions.set(ip, list);
    return false;
  }
  list.push(now);
  formSubmissions.set(ip, list);
  return true;
}
