import type {
  AdminConfig,
  AdminOverviewData,
  AuditLogEntry,
  BlockedDate,
  Booking,
  Inquiry,
  PublicApiEnvelope,
  PublicConfig,
  PublicSettings,
  Review,
  Room,
  SessionUser,
  SettingsRow,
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

function isEmbeddedFrame(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

async function requestJson<T>(
  url: string,
  options?: {
    method?: 'GET' | 'POST';
    body?: Record<string, unknown>;
    isAdmin?: boolean;
    signal?: AbortSignal;
  },
): Promise<PublicApiEnvelope<T>> {
  const method = options?.method ?? 'GET';
  const headers: Record<string, string> = {};
  if (method === 'POST') {
    headers['Content-Type'] = 'application/json';
  }
  if (options?.isAdmin) {
    headers['X-Requested-With'] = 'XMLHttpRequest';
    if (isEmbeddedFrame()) {
      headers['X-Embedded-Context'] = '1';
    }
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method,
      credentials: 'include',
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

export const adminApi = {
  getConfig: () => requestJson<AdminConfig>('/api/admin/config', { isAdmin: true }),
  getSession: () => requestJson<SessionUser>('/api/admin/session', { isAdmin: true }),

  login: (username: string, password: string, keepSignedIn: boolean) =>
    requestJson<SessionUser>('/api/admin/login', {
      method: 'POST',
      isAdmin: true,
      body: { username, password, keepSignedIn },
    }),

  loginDemo: () =>
    requestJson<SessionUser>('/api/admin/login', {
      method: 'POST',
      isAdmin: true,
      body: { demo: true },
    }),

  logout: () =>
    requestJson<{ loggedOut: boolean }>('/api/admin/logout', { method: 'POST', isAdmin: true }),

  getOverview: () => requestJson<AdminOverviewData>('/api/admin/overview', { isAdmin: true }),

  getInquiries: () => requestJson<Inquiry[]>('/api/admin/inquiries', { isAdmin: true }),
  updateInquiry: (
    id: string,
    fields: Partial<Pick<Inquiry, 'Status' | 'Notes'>>,
    expectedLastUpdated?: string,
  ) =>
    requestJson<Inquiry>('/api/admin/inquiries/update', {
      method: 'POST',
      isAdmin: true,
      body: { id, fields, expectedLastUpdated },
    }),
  bulkUpdateInquiries: (
    items: Array<{ id: string; expectedLastUpdated?: string }>,
    status: Inquiry['Status'],
  ) =>
    requestJson<Array<{ id: string; ok: boolean; error?: string }>>(
      '/api/admin/inquiries/bulk-status',
      { method: 'POST', isAdmin: true, body: { items, status } },
    ),
  convertInquiryToBooking: (payload: {
    inquiryId: string;
    expectedLastUpdated?: string;
    roomId: string;
    checkIn: string;
    checkOut: string;
    guests: number;
    name: string;
    phone: string;
    email?: string;
    roomTotal?: number;
    taxes?: number;
    total?: number;
    paymentStatus: Booking['PaymentStatus'];
    notes?: string;
  }) =>
    requestJson<Booking>('/api/admin/inquiries/convert', {
      method: 'POST',
      isAdmin: true,
      body: payload,
    }),

  getBookings: () => requestJson<Booking[]>('/api/admin/bookings', { isAdmin: true }),
  createBooking: (payload: Partial<Booking>) =>
    requestJson<Booking>('/api/admin/bookings/create', {
      method: 'POST',
      isAdmin: true,
      body: payload as Record<string, unknown>,
    }),
  updateBooking: (id: string, fields: Partial<Booking>) =>
    requestJson<Booking>('/api/admin/bookings/update', {
      method: 'POST',
      isAdmin: true,
      body: { id, fields },
    }),

  getCalendar: () =>
    requestJson<{
      rooms: Room[];
      bookings: Booking[];
      blockedDates: BlockedDate[];
      pendingInquiries: Inquiry[];
    }>('/api/admin/calendar', { isAdmin: true }),
  blockDates: (payload: { startDate: string; endDate: string; roomId: string; reason: string }) =>
    requestJson<BlockedDate[]>('/api/admin/calendar/block', {
      method: 'POST',
      isAdmin: true,
      body: payload,
    }),
  unblockDate: (date: string, roomId: string) =>
    requestJson<{ date: string; roomId: string }>('/api/admin/calendar/unblock', {
      method: 'POST',
      isAdmin: true,
      body: { date, roomId },
    }),

  getRooms: () => requestJson<Room[]>('/api/admin/rooms', { isAdmin: true }),
  createRoom: (payload: Record<string, unknown>) =>
    requestJson<Room>('/api/admin/rooms/create', { method: 'POST', isAdmin: true, body: payload }),
  updateRoom: (id: string, fields: Record<string, unknown>) =>
    requestJson<Room>('/api/admin/rooms/update', {
      method: 'POST',
      isAdmin: true,
      body: { id, fields },
    }),

  getReviews: () => requestJson<Review[]>('/api/admin/reviews', { isAdmin: true }),
  updateReview: (id: string, fields: Partial<Pick<Review, 'Status' | 'Text'>>) =>
    requestJson<Review>('/api/admin/reviews/update', {
      method: 'POST',
      isAdmin: true,
      body: { id, fields },
    }),

  getSettings: () => requestJson<SettingsRow[]>('/api/admin/settings', { isAdmin: true }),
  updateSetting: (key: string, value: string) =>
    requestJson<SettingsRow>('/api/admin/settings/update', {
      method: 'POST',
      isAdmin: true,
      body: { key, value },
    }),
  createSetting: (key: string, value: string) =>
    requestJson<SettingsRow>('/api/admin/settings/create', {
      method: 'POST',
      isAdmin: true,
      body: { key, value },
    }),

  getAuditLog: () => requestJson<AuditLogEntry[]>('/api/admin/audit', { isAdmin: true }),
};
