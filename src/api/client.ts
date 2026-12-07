import type {
  PlatformListing,
  PublicApiEnvelope,
  PublicConfig,
  PublicSettings,
  Review,
  Room,
  UnavailableSlot,
} from '../shared/types';

export class ApiClientError extends Error {
  status: number;
  code?: string;
  missing?: string[];
  conflict?: boolean;
  fieldErrors?: Record<string, string>;

  constructor(
    message: string,
    status: number,
    options?: {
      code?: string;
      missing?: string[];
      conflict?: boolean;
      fieldErrors?: Record<string, string>;
    },
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = options?.code;
    this.missing = options?.missing;
    this.conflict = options?.conflict;
    this.fieldErrors = options?.fieldErrors;
  }
}

async function requestJson<T>(
  url: string,
  options?: {
    method?: 'GET' | 'POST';
    body?: Record<string, unknown>;
    signal?: AbortSignal;
  },
): Promise<PublicApiEnvelope<T>> {
  const method = options?.method ?? 'GET';
  const headers: Record<string, string> = {};
  if (method === 'POST') {
    headers['Content-Type'] = 'application/json';
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers,
      signal: options?.signal,
      body: method === 'POST' ? JSON.stringify(options?.body ?? {}) : undefined,
    });
  } catch {
    throw new ApiClientError('Network connection error. Please check your internet and try again.', 0);
  }

  let json: PublicApiEnvelope<T> & {
    code?: string;
    missing?: string[];
    conflict?: boolean;
    fieldErrors?: Record<string, string>;
  };
  try {
    json = await res.json();
  } catch {
    console.error('[API] Non-JSON response:', res.status, url);
    throw new ApiClientError(`Server not reachable (code ${res.status})`, res.status);
  }

  if (!res.ok || !json.ok) {
    throw new ApiClientError(json.error || 'Request failed.', res.status, {
      code: json.code,
      missing: Array.isArray(json.missing) ? json.missing : undefined,
      conflict: json.conflict,
      fieldErrors: json.fieldErrors,
    });
  }

  return json;
}

export const publicApi = {
  getConfig: () => requestJson<PublicConfig>('/api/public/config'),
  getRooms: (signal?: AbortSignal) => requestJson<Room[]>('/api/public/rooms', { signal }),
  getPlatforms: (signal?: AbortSignal) =>
    requestJson<PlatformListing[]>('/api/public/platforms', { signal }),
  getSettings: () => requestJson<PublicSettings>('/api/public/settings'),
  getReviews: () => requestJson<Review[]>('/api/public/reviews'),
  getUnavailable: () => requestJson<UnavailableSlot[]>('/api/public/unavailable'),

  submitInquiry: (payload: {
    name: string;
    phone: string;
    email?: string;
    message?: string;
    type: 'Enquiry' | 'Booking Request';
    source: 'Home search bar' | 'Book page' | 'Contact page' | 'Room page';
    room?: string;
    checkIn?: string;
    checkOut?: string;
    guests?: number;
    website?: string; // honeypot
    formLoadedAt: number;
    turnstileToken?: string;
  }) => requestJson<{ inquiryId: string }>('/api/public/inquiry', { method: 'POST', body: payload }),

  submitReview: (payload: {
    name: string;
    city: string;
    stayMonth: string;
    rating: number;
    text: string;
    website?: string;
    formLoadedAt: number;
    turnstileToken?: string;
  }) => requestJson<{ reviewId: string }>('/api/public/review', { method: 'POST', body: payload }),
};
