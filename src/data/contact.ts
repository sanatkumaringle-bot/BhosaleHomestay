import type { PublicSettings } from '../shared/types';

/**
 * Single source of truth for the owner's contact details.
 * Settings values from the Google Sheet (phone, whatsapp) override these when non-empty;
 * otherwise these built-in fallback values are used everywhere.
 */
export const OWNER_PHONE_DISPLAY = '+91 82757 52262';
export const OWNER_PHONE_TEL = 'tel:+918275752262';
export const OWNER_PHONE_E164 = '+918275752262';
export const OWNER_WHATSAPP = '918275752262';

export const WHATSAPP_MAX_MESSAGE_LENGTH = 890;
export const SHEET_SAVE_REDIRECT_TIMEOUT_MS = 4000;

/**
 * Normalise any phone/WhatsApp number to digits-only with country code (e.g. 918275752262).
 * Removes spaces, dashes, "+" and any other non-digit characters.
 * If 10 digits (or 11 digits with leading 0), prepends "91".
 * Falls back to OWNER_WHATSAPP when empty.
 */
export function normalizeOwnerDigits(raw?: string | null): string {
  let digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return OWNER_WHATSAPP;
  if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return digits;
}

/** Format a phone string for human display, falling back to OWNER_PHONE_DISPLAY. */
export function formatOwnerPhoneDisplay(raw?: string | null): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return OWNER_PHONE_DISPLAY;
  // If raw is plain digits (e.g. "8275752262" or "918275752262"), format cleanly as +91 XXXXX XXXXX
  const digits = normalizeOwnerDigits(trimmed);
  if (/^\+?\d[\d\s-]*$/.test(trimmed) && digits.length === 12 && digits.startsWith('91')) {
    const local = digits.slice(2);
    return `+91 ${local.slice(0, 5)} ${local.slice(5)}`;
  }
  return trimmed;
}

/** Build a tel: href, falling back to OWNER_PHONE_TEL. */
export function buildOwnerTelHref(raw?: string | null): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return OWNER_PHONE_TEL;
  return `tel:+${normalizeOwnerDigits(trimmed)}`;
}

/** Build E.164 phone number (+918275752262) for structured data. */
export function buildOwnerE164(raw?: string | null): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return OWNER_PHONE_E164;
  return `+${normalizeOwnerDigits(trimmed)}`;
}

export interface ResolvedOwnerContact {
  phoneDisplay: string;
  phoneTel: string;
  phoneE164: string;
  whatsappNumber: string;
}

/**
 * Resolve active owner contact from Google Sheet Settings, falling back to built-in values
 * whenever Settings.phone or Settings.whatsapp is empty.
 */
export function resolveOwnerContact(
  settings?: Pick<PublicSettings, 'phone' | 'whatsapp'> | null,
): ResolvedOwnerContact {
  const sheetPhone = settings?.phone?.trim() || '';
  const sheetWhatsapp = settings?.whatsapp?.trim() || '';
  return {
    phoneDisplay: formatOwnerPhoneDisplay(sheetPhone),
    phoneTel: buildOwnerTelHref(sheetPhone),
    phoneE164: buildOwnerE164(sheetPhone),
    whatsappNumber: normalizeOwnerDigits(sheetWhatsapp || OWNER_WHATSAPP),
  };
}

/** Build https://wa.me/<digits>?text=<encoded> using normalized digits (defaults to 918275752262). */
export function buildOwnerWhatsAppUrl(whatsappNumber: string | null | undefined, message: string): string {
  const digits = normalizeOwnerDigits(whatsappNumber);
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export interface EnquiryWhatsAppMessageInput {
  kind: 'book' | 'question';
  name?: string;
  phone?: string;
  checkIn?: string;
  checkOut?: string;
  nights?: number;
  room?: string;
  includeRoomAnyFallback?: boolean;
  guests?: number;
  message?: string;
  refId?: string;
}

/**
 * Build the plain-text WhatsApp message for enquiry and booking forms.
 * - Includes only lines for fields the guest actually filled in.
 * - Keeps total length strictly under 900 characters, truncating only the free-text Message line if needed.
 */
export function buildEnquiryWhatsAppMessage(input: EnquiryWhatsAppMessageInput): string {
  const greeting =
    input.kind === 'book'
      ? 'Hello Bhosale Holiday and Stay! I would like to book a stay.'
      : 'Hello Bhosale Holiday and Stay! I would like to ask a question.';

  const name = String(input.name || '').trim();
  const phone = String(input.phone || '').trim();
  const checkIn = String(input.checkIn || '').trim();
  const checkOut = String(input.checkOut || '').trim();
  const room = String(input.room || '').trim();
  const guests =
    typeof input.guests === 'number' && Number.isFinite(input.guests) && input.guests > 0
      ? Math.floor(input.guests)
      : null;
  const freeMessage = String(input.message || '')
    .replace(/\r\n/g, '\n')
    .replace(/\n+/g, ' ')
    .trim();
  const refId = String(input.refId || '').trim();

  const beforeMsg: string[] = [greeting];
  if (name) beforeMsg.push(`Name: ${name}`);
  if (phone) beforeMsg.push(`Phone: ${phone}`);
  if (checkIn && checkOut) {
    const nightsPart =
      typeof input.nights === 'number' && input.nights > 0
        ? ` (${input.nights} ${input.nights === 1 ? 'night' : 'nights'})`
        : '';
    beforeMsg.push(`Dates: ${checkIn} to ${checkOut}${nightsPart}`);
  }
  if (room) {
    beforeMsg.push(`Room: ${room}`);
  } else if (input.includeRoomAnyFallback) {
    beforeMsg.push('Room: Any');
  }
  if (guests !== null) {
    beforeMsg.push(`Guests: ${guests}`);
  }

  const afterMsg: string[] = [];
  if (refId) {
    afterMsg.push(`Ref: ${refId}`);
  }

  if (!freeMessage) {
    return [...beforeMsg, ...afterMsg].join('\n').slice(0, WHATSAPP_MAX_MESSAGE_LENGTH);
  }

  const staticText = [...beforeMsg, 'Message: ', ...afterMsg].join('\n');
  const availableForMessage = WHATSAPP_MAX_MESSAGE_LENGTH - staticText.length;

  if (availableForMessage <= 0) {
    return [...beforeMsg, ...afterMsg].join('\n').slice(0, WHATSAPP_MAX_MESSAGE_LENGTH);
  }

  const truncatedMessage =
    freeMessage.length > availableForMessage
      ? `${freeMessage.slice(0, Math.max(0, availableForMessage - 1)).trimEnd()}…`
      : freeMessage;

  return [...beforeMsg, `Message: ${truncatedMessage}`, ...afterMsg].join('\n');
}

/**
 * Race a Sheet save promise against a 4-second timeout so slow networks never block WhatsApp handoff.
 * The original promise still completes in the background to ensure the row is saved to the Sheet.
 */
export async function raceWithTimeout<T>(
  promise: Promise<T>,
  timeoutMs = SHEET_SAVE_REDIRECT_TIMEOUT_MS,
): Promise<{ status: 'resolved'; value: T } | { status: 'timeout' } | { status: 'rejected'; error: unknown }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise((resolve) => {
      let settled = false;
      timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve({ status: 'timeout' });
        }
      }, timeoutMs);

      promise.then(
        (value) => {
          if (!settled) {
            settled = true;
            if (timer) clearTimeout(timer);
            resolve({ status: 'resolved', value });
          }
        },
        (error) => {
          if (!settled) {
            settled = true;
            if (timer) clearTimeout(timer);
            resolve({ status: 'rejected', error });
          }
        },
      );
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Navigate to WhatsApp via window.location.href (not window.open) so iPhone Safari & Android do not block it. */
export function redirectToWhatsApp(url: string): void {
  if (typeof window === 'undefined' || !url) return;
  window.setTimeout(() => {
    window.location.href = url;
  }, 60);
}
