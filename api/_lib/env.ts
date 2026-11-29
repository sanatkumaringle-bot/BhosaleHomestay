export const ALL_REQUIRED_ENV_VARS = [
  'APPS_SCRIPT_URL',
  'API_SECRET',
  'ADMIN_SECRET',
  'SESSION_SECRET',
  'ADMIN_USERNAME',
  'ADMIN_PASSWORD',
] as const;

export const PUBLIC_REQUIRED_ENV_VARS = ['APPS_SCRIPT_URL', 'API_SECRET'] as const;

export type RequiredEnvVar = (typeof ALL_REQUIRED_ENV_VARS)[number];

export function isDemoMode(): boolean {
  return process.env.DEMO_MODE === 'true';
}

/** Returns ONLY the missing environment variable NAMES (never their values). */
export function getMissingEnvVars(
  names: readonly RequiredEnvVar[] = ALL_REQUIRED_ENV_VARS,
): string[] {
  return names.filter((name) => {
    const val = process.env[name];
    return typeof val !== 'string' || val.trim().length === 0;
  });
}

export function getEnvValue(name: RequiredEnvVar): string {
  return (process.env[name] || '').trim();
}

export function getRawEnvValue(name: RequiredEnvVar): string {
  return process.env[name] || '';
}

export function buildNotConfiguredPayload(missing: string[]) {
  return {
    ok: false as const,
    code: 'NOT_CONFIGURED' as const,
    error: 'Server environment variables are not configured.',
    missing,
  };
}
