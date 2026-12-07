/**
 * Best-effort public form rate limiting for serverless functions:
 * - Uses Upstash Redis REST API when UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are set
 * - Falls back automatically to per-instance in-memory counters otherwise
 */

const FORM_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const FORM_MAX_SUBMISSIONS = 5;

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
