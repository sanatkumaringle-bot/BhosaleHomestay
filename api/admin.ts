import type {
  AdminOverviewData,
  AuditLogEntry,
  BlockedDate,
  Booking,
  Inquiry,
  RawRoomRow,
  Review,
  SettingsRow,
} from '../src/shared/types.js';
import {
  calculateNights,
  calculateStayEstimate,
  expandInclusiveDates,
  expandStayDates,
  formatISTTimestamp,
  getTodayIST,
  hasDateConflict,
  normalizeIndianPhone,
  normalizeRoomRow,
  parseNumber,
  sanitizeAllowedAmenities,
} from '../src/shared/validation.js';
import {
  adminAppendSheet,
  adminDeleteSheet,
  adminListSheet,
  adminUpdateSheet,
  AppsScriptError,
} from './_lib/appsScript.js';
import {
  authenticateAdminRequest,
  AuthError,
  clearSessionCookie,
  hasCsrfHeader,
  setSessionCookie,
  verifyDemoAdminLogin,
  verifyPasswordAdminLogin,
} from './_lib/auth.js';
import {
  ALL_REQUIRED_ENV_VARS,
  buildNotConfiguredPayload,
  getMissingEnvVars,
  isDemoMode,
} from './_lib/env.js';
import {
  getClientIp,
  getRouteSubpath,
  readJsonBody,
  sendJson,
  withJsonHandler,
  type ApiRequest,
  type ApiResponse,
} from './_lib/http.js';

const READABLE_SHEETS = new Set([
  'Inquiries',
  'Bookings',
  'Rooms',
  'BlockedDates',
  'Reviews',
  'Settings',
  'AuditLog',
]);
const APPENDABLE_SHEETS = new Set(['Bookings', 'BlockedDates', 'Rooms', 'Settings']);
const UPDATABLE_SHEETS = new Set(['Inquiries', 'Bookings', 'Rooms', 'Reviews', 'Settings']);

function sendAdminError(res: ApiResponse, err: unknown, fallbackMessage: string): void {
  if (err instanceof AuthError) {
    if (err.code === 'NOT_CONFIGURED' && Array.isArray(err.missing)) {
      sendJson(res, 500, buildNotConfiguredPayload(err.missing));
      return;
    }
    sendJson(res, err.statusCode, { ok: false, error: err.message });
    return;
  }
  if (err instanceof AppsScriptError) {
    if (err.reasonCode === 'NOT_CONFIGURED' && Array.isArray(err.missing)) {
      sendJson(res, 500, buildNotConfiguredPayload(err.missing));
      return;
    }
    sendJson(res, err.statusCode, {
      ok: false,
      error: err.message,
      conflict: err.isConflict || undefined,
    });
    return;
  }
  const status = (err as { statusCode?: number })?.statusCode || 500;
  const msg = err instanceof Error ? err.message : fallbackMessage;
  sendJson(res, status, { ok: false, error: msg || fallbackMessage });
}

async function handleAdmin(req: ApiRequest, res: ApiResponse): Promise<void> {
  // Never cache and never index any admin endpoint
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');

  // CSRF check on all non-GET/HEAD/OPTIONS admin requests
  if (!hasCsrfHeader(req)) {
    sendJson(res, 403, { ok: false, error: 'Missing required security header.' });
    return;
  }

  const method = (req.method || 'GET').toUpperCase();
  const subpath = getRouteSubpath(req, '/api/admin');

  // --- GET /api/admin/config ---
  if (subpath === 'config') {
    if (method !== 'GET') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    const demo = isDemoMode();
    const missing = getMissingEnvVars(ALL_REQUIRED_ENV_VARS);
    if (missing.length > 0 && !demo) {
      sendJson(res, 500, {
        ...buildNotConfiguredPayload(missing),
        demoMode: false,
      });
      return;
    }
    sendJson(res, 200, {
      ok: true,
      data: {
        configured: missing.length === 0,
        missingEnvVars: missing,
        demoMode: demo,
      },
    });
    return;
  }

  // --- POST /api/admin/login ---
  if (subpath === 'login') {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    const body = await readJsonBody(req);
    const keepSignedIn = Boolean(body.keepSignedIn);

    try {
      if (body.demo === true) {
        const user = await verifyDemoAdminLogin();
        if (!setSessionCookie(req, res, user, keepSignedIn)) {
          sendJson(res, 500, buildNotConfiguredPayload(getMissingEnvVars(ALL_REQUIRED_ENV_VARS)));
          return;
        }
        sendJson(res, 200, { ok: true, data: user });
        return;
      }

      const username = typeof body.username === 'string' ? body.username : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const user = await verifyPasswordAdminLogin(username, password, getClientIp(req));
      if (!setSessionCookie(req, res, user, keepSignedIn)) {
        sendJson(res, 500, buildNotConfiguredPayload(getMissingEnvVars(ALL_REQUIRED_ENV_VARS)));
        return;
      }
      sendJson(res, 200, { ok: true, data: user });
    } catch (err) {
      sendAdminError(res, err, 'Incorrect ID or password.');
    }
    return;
  }

  // --- POST /api/admin/logout ---
  if (subpath === 'logout') {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    clearSessionCookie(req, res);
    sendJson(res, 200, { ok: true, data: { loggedOut: true } });
    return;
  }

  // --- Ensure required server env vars exist when not in Demo Mode ---
  if (!isDemoMode()) {
    const missing = getMissingEnvVars(ALL_REQUIRED_ENV_VARS);
    if (missing.length > 0) {
      sendJson(res, 500, buildNotConfiguredPayload(missing));
      return;
    }
  }

  // --- All routes below require a valid stateless signed session cookie ---
  const adminUser = authenticateAdminRequest(req, res);
  if (!adminUser) {
    sendJson(res, 401, { ok: false, error: 'Please sign in to continue.' });
    return;
  }

  const adminUsername = adminUser.username;

  // --- GET /api/admin/session ---
  if (subpath === 'session') {
    if (method !== 'GET') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    sendJson(res, 200, { ok: true, data: adminUser });
    return;
  }

  // --- GET /api/admin/overview ---
  if (subpath === 'overview') {
    if (method !== 'GET') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    try {
      const [rawInquiries, rawBookings, rawRooms] = await Promise.all([
        adminListSheet<Inquiry>('Inquiries', adminUsername),
        adminListSheet<Booking>('Bookings', adminUsername),
        adminListSheet<RawRoomRow>('Rooms', adminUsername),
      ]);

      const inquiries = rawInquiries.map((i) => ({
        ...i,
        Guests: parseNumber(i.Guests, 1),
      }));
      const bookings = rawBookings.map((b) => ({
        ...b,
        Nights: parseNumber(b.Nights, 1),
        Guests: parseNumber(b.Guests, 1),
        RoomTotal: parseNumber(b.RoomTotal, 0),
        Taxes: parseNumber(b.Taxes, 0),
        Total: parseNumber(b.Total, 0),
      }));
      const rooms = rawRooms.map(normalizeRoomRow).filter((r) => r.Active);

      const today = getTodayIST();
      const currentMonthPrefix = today.slice(0, 7);
      const [yearNum, monthNum] = currentMonthPrefix.split('-').map(Number);
      const totalDaysThisMonth = new Date(Date.UTC(yearNum, monthNum, 0)).getUTCDate();

      const newInquiries = inquiries.filter((i) => i.Status === 'New');
      const todaysCheckIns = bookings.filter(
        (b) => (b.Status === 'Confirmed' || b.Status === 'Pending') && b.CheckIn === today,
      ).length;
      const todaysCheckOuts = bookings.filter(
        (b) => (b.Status === 'Confirmed' || b.Status === 'Completed') && b.CheckOut === today,
      ).length;
      const pendingBookings = bookings.filter((b) => b.Status === 'Pending').length;

      const monthRevenue = bookings
        .filter(
          (b) =>
            (b.Status === 'Confirmed' || b.Status === 'Completed') &&
            String(b.CheckIn || '').startsWith(currentMonthPrefix),
        )
        .reduce((sum, b) => sum + b.Total, 0);

      const twoHoursAgoMs = Date.now() - 2 * 60 * 60 * 1000;
      const needsAttention = newInquiries
        .filter((i) => {
          const ts = Date.parse(`${i.CreatedAt}+05:30`);
          return Number.isFinite(ts) ? ts <= twoHoursAgoMs : false;
        })
        .sort((a, b) => String(a.CreatedAt).localeCompare(String(b.CreatedAt)));

      const countsByDay = new Map<string, number>();
      for (const inq of inquiries) {
        const day = String(inq.CreatedAt || '').slice(0, 10);
        if (day) countsByDay.set(day, (countsByDay.get(day) || 0) + 1);
      }
      const inquiriesLast30Days: Array<{ date: string; count: number }> = [];
      const [ty, tm, td] = today.split('-').map(Number);
      for (let offset = 29; offset >= 0; offset--) {
        const dt = new Date(Date.UTC(ty, tm - 1, td - offset));
        const iso = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
        inquiriesLast30Days.push({ date: iso, count: countsByDay.get(iso) || 0 });
      }

      const roomOccupancy = rooms.map((room) => {
        const bookedDays = new Set<string>();
        for (const b of bookings) {
          if (b.RoomID !== room.RoomID) continue;
          if (b.Status !== 'Confirmed' && b.Status !== 'Completed') continue;
          for (const d of expandStayDates(b.CheckIn, b.CheckOut)) {
            if (d.startsWith(currentMonthPrefix)) bookedDays.add(d);
          }
        }
        const bookedDaysThisMonth = bookedDays.size;
        const occupancyPct = Math.round((bookedDaysThisMonth / totalDaysThisMonth) * 100);
        return {
          roomId: room.RoomID,
          roomNumber: room.RoomNumber,
          name: room.Name,
          bookedDaysThisMonth,
          totalDaysThisMonth,
          occupancyPct,
        };
      });

      const data: AdminOverviewData = {
        stats: {
          newInquiries: newInquiries.length,
          todaysCheckIns,
          todaysCheckOuts,
          pendingBookings,
          monthRevenue,
        },
        needsAttention,
        inquiriesLast30Days,
        roomOccupancy,
        lastUpdated: formatISTTimestamp(),
      };

      sendJson(res, 200, { ok: true, data });
    } catch (err) {
      sendAdminError(res, err, 'Could not reach the Sheet.');
    }
    return;
  }

  // --- Inquiries ---
  if (subpath === 'inquiries') {
    if (method !== 'GET') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    try {
      const rows = await adminListSheet<Inquiry>('Inquiries', adminUsername);
      const normalized = rows
        .map((r) => ({ ...r, Guests: parseNumber(r.Guests, 1) }))
        .sort((a, b) => String(b.CreatedAt || '').localeCompare(String(a.CreatedAt || '')));
      sendJson(res, 200, { ok: true, data: normalized });
    } catch (err) {
      sendAdminError(res, err, 'Could not load inquiries.');
    }
    return;
  }

  if (subpath === 'inquiries/update') {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    const { id, fields, expectedLastUpdated } = (await readJsonBody(req)) as {
      id?: string;
      fields?: Record<string, unknown>;
      expectedLastUpdated?: string;
    };
    if (!id || !fields) {
      sendJson(res, 400, { ok: false, error: 'Missing inquiry ID or update fields.' });
      return;
    }
    try {
      const allowed: Record<string, unknown> = {};
      if (fields.Status !== undefined) allowed.Status = fields.Status;
      if (fields.Notes !== undefined) allowed.Notes = String(fields.Notes);

      const updated = await adminUpdateSheet(
        'Inquiries',
        id,
        allowed,
        adminUsername,
        expectedLastUpdated,
      );
      sendJson(res, 200, { ok: true, data: updated });
    } catch (err) {
      sendAdminError(res, err, 'Could not update inquiry.');
    }
    return;
  }

  if (subpath === 'inquiries/bulk-status') {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    const { items, status } = (await readJsonBody(req)) as {
      items?: Array<{ id: string; expectedLastUpdated?: string }>;
      status?: Inquiry['Status'];
    };
    if (!Array.isArray(items) || items.length === 0 || !status) {
      sendJson(res, 400, { ok: false, error: 'Select at least one inquiry and a status.' });
      return;
    }
    try {
      const results: Array<{ id: string; ok: boolean; error?: string }> = [];
      for (const item of items) {
        try {
          await adminUpdateSheet(
            'Inquiries',
            item.id,
            { Status: status },
            adminUsername,
            item.expectedLastUpdated,
          );
          results.push({ id: item.id, ok: true });
        } catch (e) {
          results.push({ id: item.id, ok: false, error: e instanceof Error ? e.message : 'Failed' });
        }
      }
      sendJson(res, 200, { ok: true, data: results });
    } catch (err) {
      sendAdminError(res, err, 'Bulk update failed.');
    }
    return;
  }

  if (subpath === 'inquiries/convert') {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    const body = await readJsonBody(req);
    const inquiryId = String(body.inquiryId || '');
    const expectedLastUpdated = String(body.expectedLastUpdated || '');
    const roomId = String(body.roomId || '');
    const checkIn = String(body.checkIn || '');
    const checkOut = String(body.checkOut || '');
    const guests = parseNumber(body.guests, 2);
    const name = String(body.name || '').trim();
    const phone = normalizeIndianPhone(String(body.phone || ''));
    const email = String(body.email || '').trim();
    const paymentStatus = String(body.paymentStatus || 'Unpaid');
    const notes = String(body.notes || '').trim();

    const nights = calculateNights(checkIn, checkOut);
    if (!inquiryId || !roomId || nights <= 0 || !name) {
      sendJson(res, 400, {
        ok: false,
        error: 'Valid room, check-in, check-out, and guest name are required.',
      });
      return;
    }

    try {
      const [rawRooms, rawBookings, rawBlocks] = await Promise.all([
        adminListSheet<RawRoomRow>('Rooms', adminUsername),
        adminListSheet<Booking>('Bookings', adminUsername),
        adminListSheet<BlockedDate>('BlockedDates', adminUsername),
      ]);
      const room = rawRooms.map(normalizeRoomRow).find((r) => r.RoomID === roomId);
      if (!room) {
        sendJson(res, 404, { ok: false, error: 'Selected room not found.' });
        return;
      }

      const conflict = hasDateConflict(roomId, checkIn, checkOut, rawBookings, rawBlocks);
      if (conflict.conflict) {
        sendJson(res, 409, {
          ok: false,
          conflict: true,
          error: `Date conflict detected: ${conflict.reason}`,
        });
        return;
      }

      const est = calculateStayEstimate(room.OfferPrice, room.Taxes, nights);
      const roomTotal =
        body.roomTotal !== undefined ? parseNumber(body.roomTotal, est.roomTotal) : est.roomTotal;
      const taxes =
        body.taxes !== undefined ? parseNumber(body.taxes, est.taxesTotal) : est.taxesTotal;
      const total =
        body.total !== undefined ? parseNumber(body.total, roomTotal + taxes) : roomTotal + taxes;

      const createdBooking = await adminAppendSheet(
        'Bookings',
        {
          InquiryID: inquiryId,
          Name: name,
          Phone: phone,
          Email: email,
          RoomID: roomId,
          CheckIn: checkIn,
          CheckOut: checkOut,
          Nights: nights,
          Guests: guests,
          RoomTotal: roomTotal,
          Taxes: taxes,
          Total: total,
          PaymentStatus: paymentStatus,
          Status: 'Confirmed',
          Notes: notes,
        },
        adminUsername,
      );

      await adminUpdateSheet(
        'Inquiries',
        inquiryId,
        { Status: 'Confirmed' },
        adminUsername,
        expectedLastUpdated || undefined,
      );

      sendJson(res, 201, { ok: true, data: createdBooking });
    } catch (err) {
      sendAdminError(res, err, 'Could not convert inquiry to booking.');
    }
    return;
  }

  // --- Bookings ---
  if (subpath === 'bookings') {
    if (method !== 'GET') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    try {
      const rows = await adminListSheet<Booking>('Bookings', adminUsername);
      const normalized = rows
        .map((b) => ({
          ...b,
          Nights: parseNumber(b.Nights, 1),
          Guests: parseNumber(b.Guests, 1),
          RoomTotal: parseNumber(b.RoomTotal, 0),
          Taxes: parseNumber(b.Taxes, 0),
          Total: parseNumber(b.Total, 0),
        }))
        .sort((a, b) => String(b.CreatedAt || '').localeCompare(String(a.CreatedAt || '')));
      sendJson(res, 200, { ok: true, data: normalized });
    } catch (err) {
      sendAdminError(res, err, 'Could not load bookings.');
    }
    return;
  }

  if (subpath === 'bookings/create') {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    const body = await readJsonBody(req);
    const checkIn = String(body.CheckIn || '');
    const checkOut = String(body.CheckOut || '');
    const nights = calculateNights(checkIn, checkOut);
    const roomId = String(body.RoomID || '');

    if (!roomId || nights <= 0 || !String(body.Name || '').trim()) {
      sendJson(res, 400, { ok: false, error: 'Guest name, room, and valid dates are required.' });
      return;
    }

    try {
      const created = await adminAppendSheet(
        'Bookings',
        {
          InquiryID: String(body.InquiryID || ''),
          Name: String(body.Name).trim(),
          Phone: normalizeIndianPhone(String(body.Phone || '')),
          Email: String(body.Email || '').trim(),
          RoomID: roomId,
          CheckIn: checkIn,
          CheckOut: checkOut,
          Nights: nights,
          Guests: parseNumber(body.Guests, 2),
          RoomTotal: parseNumber(body.RoomTotal, 0),
          Taxes: parseNumber(body.Taxes, 0),
          Total: parseNumber(body.Total, 0),
          PaymentStatus: String(body.PaymentStatus || 'Unpaid'),
          Status: String(body.Status || 'Confirmed'),
          Notes: String(body.Notes || ''),
        },
        adminUsername,
      );
      sendJson(res, 201, { ok: true, data: created });
    } catch (err) {
      sendAdminError(res, err, 'Could not create booking.');
    }
    return;
  }

  if (subpath === 'bookings/update') {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    const { id, fields } = (await readJsonBody(req)) as {
      id?: string;
      fields?: Record<string, unknown>;
    };
    if (!id || !fields) {
      sendJson(res, 400, { ok: false, error: 'Missing booking ID or fields.' });
      return;
    }
    try {
      const updated = await adminUpdateSheet('Bookings', id, fields, adminUsername);
      sendJson(res, 200, { ok: true, data: updated });
    } catch (err) {
      sendAdminError(res, err, 'Could not update booking.');
    }
    return;
  }

  // --- Calendar ---
  if (subpath === 'calendar') {
    if (method !== 'GET') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    try {
      const [rawRooms, rawBookings, rawBlocks, rawInquiries] = await Promise.all([
        adminListSheet<RawRoomRow>('Rooms', adminUsername),
        adminListSheet<Booking>('Bookings', adminUsername),
        adminListSheet<BlockedDate>('BlockedDates', adminUsername),
        adminListSheet<Inquiry>('Inquiries', adminUsername),
      ]);

      const rooms = rawRooms.map(normalizeRoomRow).sort((a, b) => a.SortOrder - b.SortOrder);
      const bookings = rawBookings.map((b) => ({
        ...b,
        Nights: parseNumber(b.Nights, 1),
        Guests: parseNumber(b.Guests, 1),
        Total: parseNumber(b.Total, 0),
      }));
      const pendingInquiries = rawInquiries.filter(
        (i) => (i.Status === 'New' || i.Status === 'Contacted') && i.CheckIn && i.CheckOut,
      );

      sendJson(res, 200, {
        ok: true,
        data: {
          rooms,
          bookings,
          blockedDates: rawBlocks,
          pendingInquiries,
        },
      });
    } catch (err) {
      sendAdminError(res, err, 'Could not load calendar data.');
    }
    return;
  }

  if (subpath === 'calendar/block') {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    const { startDate, endDate, roomId, reason } = (await readJsonBody(req)) as {
      startDate?: string;
      endDate?: string;
      roomId?: string;
      reason?: string;
    };
    const dates = expandInclusiveDates(String(startDate || ''), String(endDate || startDate || ''));
    if (dates.length === 0 || !roomId) {
      sendJson(res, 400, { ok: false, error: 'Valid start/end dates and room selection required.' });
      return;
    }

    try {
      const added: unknown[] = [];
      for (const date of dates) {
        const entry = await adminAppendSheet(
          'BlockedDates',
          { Date: date, RoomID: roomId, Reason: String(reason || 'Blocked by host').trim() },
          adminUsername,
        );
        added.push(entry);
      }
      sendJson(res, 201, { ok: true, data: added });
    } catch (err) {
      sendAdminError(res, err, 'Could not block selected dates.');
    }
    return;
  }

  if (subpath === 'calendar/unblock') {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    const { date, roomId } = (await readJsonBody(req)) as { date?: string; roomId?: string };
    if (!date || !roomId) {
      sendJson(res, 400, { ok: false, error: 'Date and Room ID required.' });
      return;
    }
    try {
      await adminDeleteSheet('BlockedDates', { Date: date, RoomID: roomId }, adminUsername);
      sendJson(res, 200, { ok: true, data: { date, roomId } });
    } catch (err) {
      sendAdminError(res, err, 'Could not remove date block.');
    }
    return;
  }

  // --- Rooms ---
  if (subpath === 'rooms') {
    if (method !== 'GET') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    try {
      const raw = await adminListSheet<RawRoomRow>('Rooms', adminUsername);
      const rooms = raw.map(normalizeRoomRow).sort((a, b) => a.SortOrder - b.SortOrder);
      sendJson(res, 200, { ok: true, data: rooms });
    } catch (err) {
      sendAdminError(res, err, 'Could not load rooms.');
    }
    return;
  }

  if (subpath === 'rooms/create') {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    const body = await readJsonBody(req);
    try {
      const cleanAmenities = sanitizeAllowedAmenities(body.Amenities as string | string[]).join(', ');
      const created = await adminAppendSheet(
        'Rooms',
        {
          RoomID: String(body.RoomID || `R${body.RoomNumber || ''}`).trim(),
          RoomNumber: String(body.RoomNumber || '').trim(),
          Name: String(body.Name || '').trim(),
          Type: String(body.Type || 'Non-AC').trim(),
          Beds: String(body.Beds || '').trim(),
          MaxGuests: body.MaxGuests ?? '',
          ListedPrice: parseNumber(body.ListedPrice, 0),
          OfferPrice: parseNumber(body.OfferPrice, 0),
          Taxes: parseNumber(body.Taxes, 0),
          Amenities: cleanAmenities,
          Description: String(body.Description || '').trim(),
          ImageURLs: String(body.ImageURLs || '').trim(),
          Active: body.Active ? 'TRUE' : 'FALSE',
          SortOrder: parseNumber(body.SortOrder, 10),
        },
        adminUsername,
      );
      sendJson(res, 201, { ok: true, data: created });
    } catch (err) {
      sendAdminError(res, err, 'Could not add room.');
    }
    return;
  }

  if (subpath === 'rooms/update') {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    const { id, fields } = (await readJsonBody(req)) as {
      id?: string;
      fields?: Record<string, unknown>;
    };
    if (!id || !fields) {
      sendJson(res, 400, { ok: false, error: 'Room ID and fields are required.' });
      return;
    }
    try {
      const payload: Record<string, unknown> = { ...fields };
      if (fields.Amenities !== undefined) {
        payload.Amenities = sanitizeAllowedAmenities(fields.Amenities as string | string[]).join(', ');
      }
      if (fields.Active !== undefined) {
        payload.Active = fields.Active ? 'TRUE' : 'FALSE';
      }
      const updated = await adminUpdateSheet('Rooms', id, payload, adminUsername);
      sendJson(res, 200, { ok: true, data: updated });
    } catch (err) {
      sendAdminError(res, err, 'Could not update room.');
    }
    return;
  }

  // --- Reviews ---
  if (subpath === 'reviews') {
    if (method !== 'GET') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    try {
      const rows = await adminListSheet<Review>('Reviews', adminUsername);
      const normalized = rows
        .map((r) => ({ ...r, Rating: parseNumber(r.Rating, 5) }))
        .sort((a, b) => {
          if (a.Status === 'Pending' && b.Status !== 'Pending') return -1;
          if (a.Status !== 'Pending' && b.Status === 'Pending') return 1;
          return String(b.CreatedAt || '').localeCompare(String(a.CreatedAt || ''));
        });
      sendJson(res, 200, { ok: true, data: normalized });
    } catch (err) {
      sendAdminError(res, err, 'Could not load reviews.');
    }
    return;
  }

  if (subpath === 'reviews/update') {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    const { id, fields } = (await readJsonBody(req)) as {
      id?: string;
      fields?: Record<string, unknown>;
    };
    if (!id || !fields) {
      sendJson(res, 400, { ok: false, error: 'Review ID and fields required.' });
      return;
    }
    try {
      const allowed: Record<string, unknown> = {};
      if (fields.Status !== undefined) allowed.Status = fields.Status;
      if (fields.Text !== undefined) allowed.Text = String(fields.Text).trim();
      const updated = await adminUpdateSheet('Reviews', id, allowed, adminUsername);
      sendJson(res, 200, { ok: true, data: updated });
    } catch (err) {
      sendAdminError(res, err, 'Could not update review.');
    }
    return;
  }

  // --- Settings ---
  if (subpath === 'settings') {
    if (method !== 'GET') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    try {
      const rows = await adminListSheet<SettingsRow>('Settings', adminUsername);
      sendJson(res, 200, { ok: true, data: rows });
    } catch (err) {
      sendAdminError(res, err, 'Could not load settings.');
    }
    return;
  }

  if (subpath === 'settings/update') {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    const { key, value } = (await readJsonBody(req)) as { key?: string; value?: string };
    if (!key) {
      sendJson(res, 400, { ok: false, error: 'Setting key is required.' });
      return;
    }
    try {
      const updated = await adminUpdateSheet(
        'Settings',
        key,
        { Value: String(value ?? '') },
        adminUsername,
      );
      sendJson(res, 200, { ok: true, data: updated });
    } catch (err) {
      sendAdminError(res, err, 'Could not update setting.');
    }
    return;
  }

  if (subpath === 'settings/create') {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    const { key, value } = (await readJsonBody(req)) as { key?: string; value?: string };
    if (!key) {
      sendJson(res, 400, { ok: false, error: 'Setting key is required.' });
      return;
    }
    try {
      const created = await adminAppendSheet(
        'Settings',
        { Key: key.trim(), Value: String(value ?? '') },
        adminUsername,
      );
      sendJson(res, 200, { ok: true, data: created });
    } catch (err) {
      sendAdminError(res, err, 'Could not add setting.');
    }
    return;
  }

  // --- AuditLog ---
  if (subpath === 'audit') {
    if (method !== 'GET') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    try {
      const rows = await adminListSheet<AuditLogEntry>('AuditLog', adminUsername);
      const sorted = [...rows].sort((a, b) => String(b.Time || '').localeCompare(String(a.Time || '')));
      sendJson(res, 200, { ok: true, data: sorted });
    } catch (err) {
      sendAdminError(res, err, 'Could not load audit log.');
    }
    return;
  }

  // --- Generic Authenticated Sheet Operations (/api/admin/list, /append, /update, /delete) ---
  if (subpath === 'list') {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    const { sheet } = (await readJsonBody(req)) as { sheet?: string };
    if (!sheet || !READABLE_SHEETS.has(sheet)) {
      sendJson(res, 400, { ok: false, error: 'Invalid sheet name.' });
      return;
    }
    try {
      const data = await adminListSheet(sheet, adminUsername);
      sendJson(res, 200, { ok: true, data });
    } catch (err) {
      sendAdminError(res, err, 'Could not read sheet.');
    }
    return;
  }

  if (subpath === 'append') {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    const { sheet, row } = (await readJsonBody(req)) as {
      sheet?: string;
      row?: Record<string, unknown>;
    };
    if (!sheet || !APPENDABLE_SHEETS.has(sheet) || !row || typeof row !== 'object') {
      sendJson(res, 400, { ok: false, error: 'Valid sheet and row are required.' });
      return;
    }
    try {
      const data = await adminAppendSheet(sheet, row, adminUsername);
      sendJson(res, 201, { ok: true, data });
    } catch (err) {
      sendAdminError(res, err, 'Could not append record.');
    }
    return;
  }

  if (subpath === 'update') {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    const { sheet, id, fields, expectedLastUpdated } = (await readJsonBody(req)) as {
      sheet?: string;
      id?: string;
      fields?: Record<string, unknown>;
      expectedLastUpdated?: string;
    };
    if (!sheet || !UPDATABLE_SHEETS.has(sheet) || !id || !fields || typeof fields !== 'object') {
      sendJson(res, 400, { ok: false, error: 'Valid sheet, ID, and fields are required.' });
      return;
    }
    try {
      const data = await adminUpdateSheet(sheet, id, fields, adminUsername, expectedLastUpdated);
      sendJson(res, 200, { ok: true, data });
    } catch (err) {
      sendAdminError(res, err, 'Could not update record.');
    }
    return;
  }

  if (subpath === 'delete') {
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    const { sheet, match } = (await readJsonBody(req)) as {
      sheet?: string;
      match?: Record<string, string>;
    };
    if (sheet !== 'BlockedDates' || !match || typeof match !== 'object') {
      sendJson(res, 400, { ok: false, error: 'Only BlockedDates deletion with match criteria is supported.' });
      return;
    }
    try {
      const data = await adminDeleteSheet('BlockedDates', match, adminUsername);
      sendJson(res, 200, { ok: true, data });
    } catch (err) {
      sendAdminError(res, err, 'Could not delete record.');
    }
    return;
  }

  sendJson(res, 404, { ok: false, error: 'API route not found.' });
}

export default withJsonHandler(handleAdmin);
