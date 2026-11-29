import { Router, type Response } from 'express';
import type {
  AdminOverviewData,
  AuditLogEntry,
  BlockedDate,
  Booking,
  Inquiry,
  RawRoomRow,
  Review,
  SettingsRow,
} from '../../src/shared/types';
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
} from '../../src/shared/validation';
import {
  adminAppendSheet,
  adminDeleteSheet,
  adminListSheet,
  adminUpdateSheet,
  AppsScriptError,
  isDemoMode,
} from '../appsScript';
import {
  type AuthenticatedRequest,
  clearSessionCookie,
  getClientIp,
  getMissingAdminEnvVars,
  requireAdminAuth,
  requireCsrfHeader,
  setSessionCookie,
  verifyDemoAdminLogin,
  verifyPasswordAdminLogin,
} from '../auth';

export const adminRouter = Router();

// Admin security headers: never cache, never index
adminRouter.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  next();
});

// CSRF protection on all admin write methods
adminRouter.use(requireCsrfHeader);

function handleError(res: Response, err: unknown, fallbackMessage: string) {
  if (err instanceof AppsScriptError) {
    res.status(err.statusCode).json({
      ok: false,
      error: err.message,
      conflict: err.isConflict || undefined,
    });
    return;
  }
  const status = (err as { statusCode?: number })?.statusCode || 500;
  const msg = err instanceof Error ? err.message : fallbackMessage;
  res.status(status).json({ ok: false, error: msg || fallbackMessage });
}

/** Publicly readable admin login configuration (lists ONLY missing var NAMES, never values) */
adminRouter.get('/config', (_req, res) => {
  const missingEnvVars = getMissingAdminEnvVars();
  res.json({
    ok: true,
    data: {
      configured: missingEnvVars.length === 0,
      missingEnvVars,
      demoMode: isDemoMode(),
    },
  });
});

/** Authenticate via server-checked ID and password (or Demo Mode when DEMO_MODE=true) */
adminRouter.post('/login', async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const keepSignedIn = Boolean(body.keepSignedIn);

  try {
    if (body.demo === true) {
      const user = await verifyDemoAdminLogin();
      if (!setSessionCookie(req, res, user, keepSignedIn)) {
        res.status(503).json({ ok: false, error: 'Admin login is not configured on the server.' });
        return;
      }
      res.json({ ok: true, data: user });
      return;
    }

    const username = typeof body.username === 'string' ? body.username : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const user = await verifyPasswordAdminLogin(username, password, getClientIp(req));
    if (!setSessionCookie(req, res, user, keepSignedIn)) {
      res.status(503).json({ ok: false, error: 'Admin login is not configured on the server.' });
      return;
    }
    res.json({ ok: true, data: user });
  } catch (err) {
    handleError(res, err, 'Incorrect ID or password.');
  }
});

adminRouter.post('/logout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ ok: true, data: { loggedOut: true } });
});

// --- All routes below require a valid signed session cookie ---
adminRouter.use(requireAdminAuth);

adminRouter.get('/session', (req: AuthenticatedRequest, res) => {
  res.json({ ok: true, data: req.adminUser });
});

/** Overview Dashboard Metrics */
adminRouter.get('/overview', async (req: AuthenticatedRequest, res) => {
  const adminUsername = req.adminUser!.username;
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
    const currentMonthPrefix = today.slice(0, 7); // yyyy-MM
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

    // Inquiries still "New" for more than 2 hours, oldest first
    const twoHoursAgoMs = Date.now() - 2 * 60 * 60 * 1000;
    const needsAttention = newInquiries
      .filter((i) => {
        const ts = Date.parse(`${i.CreatedAt}+05:30`);
        return Number.isFinite(ts) ? ts <= twoHoursAgoMs : false;
      })
      .sort((a, b) => String(a.CreatedAt).localeCompare(String(b.CreatedAt)));

    // 30-day inquiry trend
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

    // Room occupancy this month (confirmed + completed bookings)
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

    res.json({ ok: true, data });
  } catch (err) {
    handleError(res, err, 'Could not reach the Sheet.');
  }
});

// --- Inquiries ---
adminRouter.get('/inquiries', async (req: AuthenticatedRequest, res) => {
  try {
    const rows = await adminListSheet<Inquiry>('Inquiries', req.adminUser!.username);
    const normalized = rows
      .map((r) => ({ ...r, Guests: parseNumber(r.Guests, 1) }))
      .sort((a, b) => String(b.CreatedAt || '').localeCompare(String(a.CreatedAt || '')));
    res.json({ ok: true, data: normalized });
  } catch (err) {
    handleError(res, err, 'Could not load inquiries.');
  }
});

adminRouter.post('/inquiries/update', async (req: AuthenticatedRequest, res) => {
  const { id, fields, expectedLastUpdated } = (req.body ?? {}) as {
    id?: string;
    fields?: Record<string, unknown>;
    expectedLastUpdated?: string;
  };
  if (!id || !fields) {
    res.status(400).json({ ok: false, error: 'Missing inquiry ID or update fields.' });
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
      req.adminUser!.username,
      expectedLastUpdated,
    );
    res.json({ ok: true, data: updated });
  } catch (err) {
    handleError(res, err, 'Could not update inquiry.');
  }
});

adminRouter.post('/inquiries/bulk-status', async (req: AuthenticatedRequest, res) => {
  const { items, status } = (req.body ?? {}) as {
    items?: Array<{ id: string; expectedLastUpdated?: string }>;
    status?: Inquiry['Status'];
  };
  if (!Array.isArray(items) || items.length === 0 || !status) {
    res.status(400).json({ ok: false, error: 'Select at least one inquiry and a status.' });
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
          req.adminUser!.username,
          item.expectedLastUpdated,
        );
        results.push({ id: item.id, ok: true });
      } catch (e) {
        results.push({ id: item.id, ok: false, error: e instanceof Error ? e.message : 'Failed' });
      }
    }
    res.json({ ok: true, data: results });
  } catch (err) {
    handleError(res, err, 'Bulk update failed.');
  }
});

adminRouter.post('/inquiries/convert', async (req: AuthenticatedRequest, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const adminUsername = req.adminUser!.username;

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
    res.status(400).json({ ok: false, error: 'Valid room, check-in, check-out, and guest name are required.' });
    return;
  }

  try {
    // Load rooms, bookings, blocked dates to calculate pricing and verify conflict before appending
    const [rawRooms, rawBookings, rawBlocks] = await Promise.all([
      adminListSheet<RawRoomRow>('Rooms', adminUsername),
      adminListSheet<Booking>('Bookings', adminUsername),
      adminListSheet<BlockedDate>('BlockedDates', adminUsername),
    ]);
    const room = rawRooms.map(normalizeRoomRow).find((r) => r.RoomID === roomId);
    if (!room) {
      res.status(404).json({ ok: false, error: 'Selected room not found.' });
      return;
    }

    const conflict = hasDateConflict(roomId, checkIn, checkOut, rawBookings, rawBlocks);
    if (conflict.conflict) {
      res.status(409).json({
        ok: false,
        conflict: true,
        error: `Date conflict detected: ${conflict.reason}`,
      });
      return;
    }

    const est = calculateStayEstimate(room.OfferPrice, room.Taxes, nights);
    const roomTotal = body.roomTotal !== undefined ? parseNumber(body.roomTotal, est.roomTotal) : est.roomTotal;
    const taxes = body.taxes !== undefined ? parseNumber(body.taxes, est.taxesTotal) : est.taxesTotal;
    const total = body.total !== undefined ? parseNumber(body.total, roomTotal + taxes) : roomTotal + taxes;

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

    res.status(201).json({ ok: true, data: createdBooking });
  } catch (err) {
    handleError(res, err, 'Could not convert inquiry to booking.');
  }
});

// --- Bookings ---
adminRouter.get('/bookings', async (req: AuthenticatedRequest, res) => {
  try {
    const rows = await adminListSheet<Booking>('Bookings', req.adminUser!.username);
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
    res.json({ ok: true, data: normalized });
  } catch (err) {
    handleError(res, err, 'Could not load bookings.');
  }
});

adminRouter.post('/bookings/create', async (req: AuthenticatedRequest, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const adminUsername = req.adminUser!.username;
  const checkIn = String(body.CheckIn || '');
  const checkOut = String(body.CheckOut || '');
  const nights = calculateNights(checkIn, checkOut);
  const roomId = String(body.RoomID || '');

  if (!roomId || nights <= 0 || !String(body.Name || '').trim()) {
    res.status(400).json({ ok: false, error: 'Guest name, room, and valid dates are required.' });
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
    res.status(201).json({ ok: true, data: created });
  } catch (err) {
    handleError(res, err, 'Could not create booking.');
  }
});

adminRouter.post('/bookings/update', async (req: AuthenticatedRequest, res) => {
  const { id, fields } = (req.body ?? {}) as { id?: string; fields?: Record<string, unknown> };
  if (!id || !fields) {
    res.status(400).json({ ok: false, error: 'Missing booking ID or fields.' });
    return;
  }
  try {
    const updated = await adminUpdateSheet('Bookings', id, fields, req.adminUser!.username);
    res.json({ ok: true, data: updated });
  } catch (err) {
    handleError(res, err, 'Could not update booking.');
  }
});

// --- Calendar ---
adminRouter.get('/calendar', async (req: AuthenticatedRequest, res) => {
  const adminUsername = req.adminUser!.username;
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

    res.json({
      ok: true,
      data: {
        rooms,
        bookings,
        blockedDates: rawBlocks,
        pendingInquiries,
      },
    });
  } catch (err) {
    handleError(res, err, 'Could not load calendar data.');
  }
});

adminRouter.post('/calendar/block', async (req: AuthenticatedRequest, res) => {
  const { startDate, endDate, roomId, reason } = (req.body ?? {}) as {
    startDate?: string;
    endDate?: string;
    roomId?: string;
    reason?: string;
  };
  const dates = expandInclusiveDates(String(startDate || ''), String(endDate || startDate || ''));
  if (dates.length === 0 || !roomId) {
    res.status(400).json({ ok: false, error: 'Valid start/end dates and room selection required.' });
    return;
  }

  try {
    const added: unknown[] = [];
    for (const date of dates) {
      const entry = await adminAppendSheet(
        'BlockedDates',
        { Date: date, RoomID: roomId, Reason: String(reason || 'Blocked by host').trim() },
        req.adminUser!.username,
      );
      added.push(entry);
    }
    res.status(201).json({ ok: true, data: added });
  } catch (err) {
    handleError(res, err, 'Could not block selected dates.');
  }
});

adminRouter.post('/calendar/unblock', async (req: AuthenticatedRequest, res) => {
  const { date, roomId } = (req.body ?? {}) as { date?: string; roomId?: string };
  if (!date || !roomId) {
    res.status(400).json({ ok: false, error: 'Date and Room ID required.' });
    return;
  }
  try {
    await adminDeleteSheet('BlockedDates', { Date: date, RoomID: roomId }, req.adminUser!.username);
    res.json({ ok: true, data: { date, roomId } });
  } catch (err) {
    handleError(res, err, 'Could not remove date block.');
  }
});

// --- Rooms ---
adminRouter.get('/rooms', async (req: AuthenticatedRequest, res) => {
  try {
    const raw = await adminListSheet<RawRoomRow>('Rooms', req.adminUser!.username);
    const rooms = raw.map(normalizeRoomRow).sort((a, b) => a.SortOrder - b.SortOrder);
    res.json({ ok: true, data: rooms });
  } catch (err) {
    handleError(res, err, 'Could not load rooms.');
  }
});

adminRouter.post('/rooms/create', async (req: AuthenticatedRequest, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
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
      req.adminUser!.username,
    );
    res.status(201).json({ ok: true, data: created });
  } catch (err) {
    handleError(res, err, 'Could not add room.');
  }
});

adminRouter.post('/rooms/update', async (req: AuthenticatedRequest, res) => {
  const { id, fields } = (req.body ?? {}) as { id?: string; fields?: Record<string, unknown> };
  if (!id || !fields) {
    res.status(400).json({ ok: false, error: 'Room ID and fields are required.' });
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
    const updated = await adminUpdateSheet('Rooms', id, payload, req.adminUser!.username);
    res.json({ ok: true, data: updated });
  } catch (err) {
    handleError(res, err, 'Could not update room.');
  }
});

// --- Reviews ---
adminRouter.get('/reviews', async (req: AuthenticatedRequest, res) => {
  try {
    const rows = await adminListSheet<Review>('Reviews', req.adminUser!.username);
    const normalized = rows
      .map((r) => ({ ...r, Rating: parseNumber(r.Rating, 5) }))
      .sort((a, b) => {
        if (a.Status === 'Pending' && b.Status !== 'Pending') return -1;
        if (a.Status !== 'Pending' && b.Status === 'Pending') return 1;
        return String(b.CreatedAt || '').localeCompare(String(a.CreatedAt || ''));
      });
    res.json({ ok: true, data: normalized });
  } catch (err) {
    handleError(res, err, 'Could not load reviews.');
  }
});

adminRouter.post('/reviews/update', async (req: AuthenticatedRequest, res) => {
  const { id, fields } = (req.body ?? {}) as { id?: string; fields?: Record<string, unknown> };
  if (!id || !fields) {
    res.status(400).json({ ok: false, error: 'Review ID and fields required.' });
    return;
  }
  try {
    const allowed: Record<string, unknown> = {};
    if (fields.Status !== undefined) allowed.Status = fields.Status;
    if (fields.Text !== undefined) allowed.Text = String(fields.Text).trim();
    const updated = await adminUpdateSheet('Reviews', id, allowed, req.adminUser!.username);
    res.json({ ok: true, data: updated });
  } catch (err) {
    handleError(res, err, 'Could not update review.');
  }
});

// --- Settings ---
adminRouter.get('/settings', async (req: AuthenticatedRequest, res) => {
  try {
    const rows = await adminListSheet<SettingsRow>('Settings', req.adminUser!.username);
    res.json({ ok: true, data: rows });
  } catch (err) {
    handleError(res, err, 'Could not load settings.');
  }
});

adminRouter.post('/settings/update', async (req: AuthenticatedRequest, res) => {
  const { key, value } = (req.body ?? {}) as { key?: string; value?: string };
  if (!key) {
    res.status(400).json({ ok: false, error: 'Setting key is required.' });
    return;
  }
  try {
    const updated = await adminUpdateSheet(
      'Settings',
      key,
      { Value: String(value ?? '') },
      req.adminUser!.username,
    );
    res.json({ ok: true, data: updated });
  } catch (err) {
    handleError(res, err, 'Could not update setting.');
  }
});

adminRouter.post('/settings/create', async (req: AuthenticatedRequest, res) => {
  const { key, value } = (req.body ?? {}) as { key?: string; value?: string };
  if (!key) {
    res.status(400).json({ ok: false, error: 'Setting key is required.' });
    return;
  }
  try {
    const created = await adminAppendSheet(
      'Settings',
      { Key: key.trim(), Value: String(value ?? '') },
      req.adminUser!.username,
    );
    res.json({ ok: true, data: created });
  } catch (err) {
    handleError(res, err, 'Could not add setting.');
  }
});

// --- AuditLog ---
adminRouter.get('/audit', async (req: AuthenticatedRequest, res) => {
  try {
    const rows = await adminListSheet<AuditLogEntry>('AuditLog', req.adminUser!.username);
    const sorted = [...rows].sort((a, b) => String(b.Time || '').localeCompare(String(a.Time || '')));
    res.json({ ok: true, data: sorted });
  } catch (err) {
    handleError(res, err, 'Could not load audit log.');
  }
});
