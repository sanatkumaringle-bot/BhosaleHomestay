import type {
  AuditLogEntry,
  BlockedDate,
  Booking,
  Inquiry,
  PublicSettings,
  Review,
  Room,
  SettingsRow,
  UnavailableSlot,
} from '../../src/shared/types.js';
import {
  expandStayDates,
  formatISTTimestamp,
  getTodayIST,
  hasDateConflict,
  normalizeRoomRow,
  parseBoolean,
  parseNumber,
} from '../../src/shared/validation.js';
import { FALLBACK_ROOMS } from '../../src/shared/fallbackRooms.js';

export { FALLBACK_ROOMS };

export const FALLBACK_PUBLIC_SETTINGS: PublicSettings = {
  phone: '',
  whatsapp: '',
  email: '',
  address: 'Ratnagiri, Maharashtra — 2.7 km from Mandavi Beach [CONFIRM full address & Google Maps link]',
  checkin_time: '12:00 PM',
  checkout_time: '10:00 AM',
  about:
    'Bhosale Holiday and Stay is a family-run coastal homestay in Ratnagiri, 2.7 km from Mandavi Beach, offering clean private rooms and warm hospitality. [CONFIRM]',
  cancellation_policy:
    'Bookings are non-refundable and cannot be cancelled free of charge once confirmed.',
  rating: '4.2',
  rating_count: '23',
  show_menu: false,
};

function offsetDateIST(daysFromToday: number): string {
  const today = getTodayIST();
  const [y, m, d] = today.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + daysFromToday));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function hoursAgoIST(hours: number): string {
  const dt = new Date(Date.now() - hours * 3600_000);
  return formatISTTimestamp(dt);
}

/** In-memory Demo Store — strictly used ONLY when DEMO_MODE=true; never writes to real Google Sheet */
class DemoStore {
  rooms: Room[] = FALLBACK_ROOMS.map((r) => ({ ...r, Amenities: [...r.Amenities], ImageURLs: [...r.ImageURLs] }));

  settings: SettingsRow[] = [
    { Key: 'phone', Value: '+91 98220 00105' },
    { Key: 'whatsapp', Value: '919822000105' },
    { Key: 'email', Value: 'stay@bhosaleholiday.example' },
    { Key: 'address', Value: 'Near Mandavi Beach Road, Ratnagiri, Maharashtra 415612 [CONFIRM]' },
    { Key: 'checkin_time', Value: '12:00 PM' },
    { Key: 'checkout_time', Value: '10:00 AM' },
    {
      Key: 'about',
      Value:
        'Bhosale Holiday and Stay is a family-hosted coastal homestay in Ratnagiri, 2.7 km from Mandavi Beach, offering clean private rooms and personal host care. [CONFIRM]',
    },
    {
      Key: 'cancellation_policy',
      Value: 'Bookings are non-refundable and cannot be cancelled free of charge once confirmed.',
    },
    { Key: 'rating', Value: '4.2' },
    { Key: 'rating_count', Value: '23' },
    { Key: 'show_menu', Value: 'FALSE' },
    {
      Key: 'reply_available',
      Value:
        'Namaste {name}! Good news from Bhosale Holiday and Stay, Ratnagiri. {room} is available for {checkIn} to {checkOut}. Reply to confirm your booking (non-refundable).',
    },
    {
      Key: 'reply_full',
      Value:
        'Namaste {name}! Thank you for contacting Bhosale Holiday and Stay. Unfortunately {room} is full for {checkIn} to {checkOut}. Would you like to check nearby dates or another room?',
    },
    {
      Key: 'reply_id',
      Value:
        'Namaste {name}! Reminder for your stay at Bhosale Holiday and Stay: please carry original Aadhaar or Driving Licence (local IDs are not accepted). Check-in is 12 PM and host Susmej will greet you.',
    },
  ];

  inquiries: Inquiry[] = [
    {
      InquiryID: 'INQ-2026-0142',
      CreatedAt: hoursAgoIST(0.5),
      Type: 'Booking Request',
      Name: 'Ritesh Kadam',
      Phone: '9422088991',
      Email: 'ritesh.k@example.com',
      Message: 'Arriving around 1 PM by car. Need parking for 1 SUV.',
      CheckIn: offsetDateIST(4),
      CheckOut: offsetDateIST(6),
      Guests: 2,
      RoomInterest: 'R105',
      Source: 'Book page',
      Status: 'New',
      Notes: '',
      LastUpdated: hoursAgoIST(0.5),
    },
    {
      InquiryID: 'INQ-2026-0141',
      CreatedAt: hoursAgoIST(3.5),
      Type: 'Booking Request',
      Name: 'Aniket Sawant',
      Phone: '9822144567',
      Email: 'aniket.s@example.com',
      Message: 'Family trip from Pune, checking availability for Deluxe AC Room 103.',
      CheckIn: offsetDateIST(7),
      CheckOut: offsetDateIST(9),
      Guests: 4,
      RoomInterest: 'R103',
      Source: 'Book page',
      Status: 'New',
      Notes: '',
      LastUpdated: hoursAgoIST(3.5),
    },
    {
      InquiryID: 'INQ-2026-0140',
      CreatedAt: hoursAgoIST(5.2),
      Type: 'Enquiry',
      Name: 'Pooja Deshmukh',
      Phone: '9876501234',
      Email: '',
      Message: 'Is mountain view room 101 available next weekend?',
      CheckIn: offsetDateIST(10),
      CheckOut: offsetDateIST(12),
      Guests: 5,
      RoomInterest: 'R101',
      Source: 'Contact page',
      Status: 'New',
      Notes: '',
      LastUpdated: hoursAgoIST(5.2),
    },
    {
      InquiryID: 'INQ-2026-0138',
      CreatedAt: hoursAgoIST(28),
      Type: 'Booking Request',
      Name: 'Dr. Milind Joshi',
      Phone: '9850123987',
      Email: 'mjoshi@example.com',
      Message: 'Booked for 2 nights, arriving from Mumbai.',
      CheckIn: offsetDateIST(1),
      CheckOut: offsetDateIST(3),
      Guests: 2,
      RoomInterest: 'R101',
      Source: 'Room page',
      Status: 'Confirmed',
      Notes: '[Demo] Confirmed advance UPI.',
      LastUpdated: hoursAgoIST(20),
    },
    {
      InquiryID: 'INQ-2026-0135',
      CreatedAt: hoursAgoIST(50),
      Type: 'Enquiry',
      Name: 'Snehal Shinde',
      Phone: '9820011223',
      Email: '',
      Message: 'Checking if outside seafood delivery reaches the homestay.',
      CheckIn: offsetDateIST(14),
      CheckOut: offsetDateIST(16),
      Guests: 3,
      RoomInterest: 'R103',
      Source: 'Home search bar',
      Status: 'Contacted',
      Notes: '[Demo] Sent WhatsApp reply with details.',
      LastUpdated: hoursAgoIST(42),
    },
  ];

  bookings: Booking[] = [
    {
      BookingID: 'BKG-2026-0012',
      InquiryID: 'INQ-2026-0138',
      CreatedAt: hoursAgoIST(20),
      Name: 'Dr. Milind Joshi',
      Phone: '9850123987',
      Email: 'mjoshi@example.com',
      RoomID: 'R101',
      CheckIn: offsetDateIST(0),
      CheckOut: offsetDateIST(2),
      Nights: 2,
      Guests: 2,
      RoomTotal: 5562,
      Taxes: 638,
      Total: 6200,
      PaymentStatus: 'Advance Paid',
      Status: 'Confirmed',
      Notes: 'Advance ₹2,000 received via UPI. Balance at check-in.',
    },
    {
      BookingID: 'BKG-2026-0011',
      InquiryID: '',
      CreatedAt: hoursAgoIST(72),
      Name: 'Mandar Kulkarni',
      Phone: '9422018832',
      Email: 'mandar@example.com',
      RoomID: 'R105',
      CheckIn: offsetDateIST(-2),
      CheckOut: offsetDateIST(0),
      Nights: 2,
      Guests: 2,
      RoomTotal: 2076,
      Taxes: 238,
      Total: 2314,
      PaymentStatus: 'Paid',
      Status: 'Completed',
      Notes: 'Checking out at 10 AM today.',
    },
    {
      BookingID: 'BKG-2026-0013',
      InquiryID: '',
      CreatedAt: hoursAgoIST(14),
      Name: 'Prasad Gokhale',
      Phone: '9765490112',
      Email: 'prasad.g@example.com',
      RoomID: 'R103',
      CheckIn: offsetDateIST(5),
      CheckOut: offsetDateIST(7),
      Nights: 2,
      Guests: 4,
      RoomTotal: 5562,
      Taxes: 638,
      Total: 6200,
      PaymentStatus: 'Unpaid',
      Status: 'Pending',
      Notes: 'Awaiting advance confirmation.',
    },
  ];

  blockedDates: BlockedDate[] = [
    { Date: offsetDateIST(12), RoomID: 'R105', Reason: 'Balcony painting & maintenance' },
    { Date: offsetDateIST(13), RoomID: 'R105', Reason: 'Balcony painting & maintenance' },
  ];

  reviews: Review[] = [
    {
      ReviewID: 'REV-001',
      CreatedAt: hoursAgoIST(240),
      Name: 'Aniket M.',
      City: 'Pune',
      StayMonth: 'October 2026',
      Rating: 5,
      Text: 'Quiet homestay, very helpful host Susmej, and a quick drive to Mandavi Beach. Clean balcony room and easy car parking.',
      Status: 'Approved',
    },
    {
      ReviewID: 'REV-002',
      CreatedAt: hoursAgoIST(180),
      Name: 'Priya & Rohan',
      City: 'Mumbai',
      StayMonth: 'October 2026',
      Rating: 4,
      Text: 'Peaceful stay with good hot water and power backup. Loved sitting on the balcony after our evening beach walk.',
      Status: 'Approved',
    },
    {
      ReviewID: 'REV-003',
      CreatedAt: hoursAgoIST(12),
      Name: 'Sagar Kulkarni',
      City: 'Kolhapur',
      StayMonth: 'November 2026',
      Rating: 5,
      Text: 'Great mountain view from Room 101 and plenty of room for our family luggage. Would happily stay again.',
      Status: 'Pending',
    },
  ];

  auditLog: AuditLogEntry[] = [
    {
      Time: hoursAgoIST(20),
      User: 'susmej',
      Action: 'adminAppend',
      RecordID: 'BKG-2026-0012',
      Details: 'Converted INQ-2026-0138 to Confirmed Booking (Room R101)',
    },
    {
      Time: hoursAgoIST(42),
      User: 'susmej',
      Action: 'adminUpdate',
      RecordID: 'INQ-2026-0135',
      Details: 'Updated Inquiry status to Contacted',
    },
  ];

  getPublicSettings(): PublicSettings {
    const map = new Map(this.settings.map((r) => [r.Key, r.Value]));
    return {
      phone: map.get('phone') ?? '',
      whatsapp: map.get('whatsapp') ?? '',
      email: map.get('email') ?? '',
      address: map.get('address') ?? '',
      checkin_time: map.get('checkin_time') ?? '12:00 PM',
      checkout_time: map.get('checkout_time') ?? '10:00 AM',
      about: map.get('about') ?? '',
      cancellation_policy:
        map.get('cancellation_policy') ?? FALLBACK_PUBLIC_SETTINGS.cancellation_policy,
      rating: map.get('rating') ?? '4.2',
      rating_count: map.get('rating_count') ?? '23',
      show_menu: parseBoolean(map.get('show_menu'), false),
    };
  }

  getActiveRooms(): Room[] {
    return this.rooms
      .filter((r) => r.Active)
      .sort((a, b) => a.SortOrder - b.SortOrder);
  }

  getApprovedReviews(): Review[] {
    return this.reviews.filter((r) => r.Status === 'Approved');
  }

  getUnavailableFromToday(): UnavailableSlot[] {
    const today = getTodayIST();
    const slots: UnavailableSlot[] = [];
    const seen = new Set<string>();

    for (const block of this.blockedDates) {
      if (block.Date >= today) {
        const key = `${block.Date}|${block.RoomID}`;
        if (!seen.has(key)) {
          seen.add(key);
          slots.push({ date: block.Date, roomId: block.RoomID });
        }
      }
    }

    for (const b of this.bookings) {
      if (b.Status !== 'Confirmed') continue;
      for (const date of expandStayDates(b.CheckIn, b.CheckOut)) {
        if (date >= today) {
          const key = `${date}|${b.RoomID}`;
          if (!seen.has(key)) {
            seen.add(key);
            slots.push({ date, roomId: b.RoomID });
          }
        }
      }
    }

    return slots.sort((a, b) => a.date.localeCompare(b.date));
  }

  addInquiry(payload: {
    name: string;
    phone: string;
    email: string;
    message: string;
    type: Inquiry['Type'];
    source: Inquiry['Source'];
    room: string;
    checkIn: string;
    checkOut: string;
    guests: number;
  }): { inquiryId: string } {
    if (payload.type === 'Booking Request' && payload.room && payload.checkIn && payload.checkOut) {
      const check = hasDateConflict(
        payload.room,
        payload.checkIn,
        payload.checkOut,
        this.bookings,
        this.blockedDates,
      );
      if (check.conflict) {
        throw new Error(`CONFLICT: ${check.reason}`);
      }
    }
    const now = formatISTTimestamp();
    const id = `INQ-${now.slice(0, 4)}-${String(143 + this.inquiries.length).padStart(4, '0')}`;
    this.inquiries.unshift({
      InquiryID: id,
      CreatedAt: now,
      Type: payload.type,
      Name: payload.name,
      Phone: payload.phone,
      Email: payload.email,
      Message: payload.message,
      CheckIn: payload.checkIn,
      CheckOut: payload.checkOut,
      Guests: payload.guests,
      RoomInterest: payload.room,
      Source: payload.source,
      Status: 'New',
      Notes: '',
      LastUpdated: now,
    });
    return { inquiryId: id };
  }

  addReview(payload: {
    name: string;
    city: string;
    stayMonth: string;
    rating: number;
    text: string;
  }): { reviewId: string } {
    const now = formatISTTimestamp();
    const id = `REV-${String(this.reviews.length + 1).padStart(3, '0')}`;
    this.reviews.unshift({
      ReviewID: id,
      CreatedAt: now,
      Name: payload.name,
      City: payload.city,
      StayMonth: payload.stayMonth,
      Rating: payload.rating,
      Text: payload.text,
      Status: 'Pending',
    });
    return { reviewId: id };
  }

  log(user: string, action: string, recordId: string, details: string) {
    this.auditLog.unshift({
      Time: formatISTTimestamp(),
      User: user,
      Action: action,
      RecordID: recordId,
      Details: details,
    });
  }

  adminList(sheet: string): unknown[] {
    switch (sheet) {
      case 'Inquiries':
        return this.inquiries;
      case 'Bookings':
        return this.bookings;
      case 'Rooms':
        return this.rooms.map((r) => ({
          ...r,
          Amenities: r.Amenities.join(', '),
          ImageURLs: r.ImageURLs.join(', '),
        }));
      case 'BlockedDates':
        return this.blockedDates;
      case 'Reviews':
        return this.reviews;
      case 'Settings':
        return this.settings;
      case 'AuditLog':
        return this.auditLog;
      default:
        throw new Error(`Unknown sheet: ${sheet}`);
    }
  }

  adminAppend(sheet: string, row: Record<string, unknown>, user: string): unknown {
    const now = formatISTTimestamp();
    if (sheet === 'Bookings') {
      const roomId = String(row.RoomID || '');
      const checkIn = String(row.CheckIn || '');
      const checkOut = String(row.CheckOut || '');
      const status = String(row.Status || 'Confirmed') as Booking['Status'];
      if (status === 'Confirmed') {
        const conflict = hasDateConflict(roomId, checkIn, checkOut, this.bookings, this.blockedDates);
        if (conflict.conflict) {
          throw new Error(`CONFLICT: ${conflict.reason}`);
        }
      }
      const id = `BKG-${now.slice(0, 4)}-${String(14 + this.bookings.length).padStart(4, '0')}`;
      const booking: Booking = {
        BookingID: id,
        InquiryID: String(row.InquiryID || ''),
        CreatedAt: now,
        Name: String(row.Name || ''),
        Phone: String(row.Phone || ''),
        Email: String(row.Email || ''),
        RoomID: roomId,
        CheckIn: checkIn,
        CheckOut: checkOut,
        Nights: parseNumber(row.Nights, 1),
        Guests: parseNumber(row.Guests, 2),
        RoomTotal: parseNumber(row.RoomTotal, 0),
        Taxes: parseNumber(row.Taxes, 0),
        Total: parseNumber(row.Total, 0),
        PaymentStatus: (String(row.PaymentStatus || 'Unpaid') as Booking['PaymentStatus']),
        Status: status,
        Notes: String(row.Notes || ''),
      };
      this.bookings.unshift(booking);
      this.log(user, 'adminAppend', id, `Created booking for ${booking.Name} (${booking.RoomID})`);
      return booking;
    }

    if (sheet === 'BlockedDates') {
      const date = String(row.Date || '');
      const roomId = String(row.RoomID || 'ALL');
      const reason = String(row.Reason || 'Blocked by host');
      const nextDay = (() => {
        const [y, m, d] = date.split('-').map(Number);
        const dt = new Date(Date.UTC(y, m - 1, d + 1));
        return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
      })();
      const conflict = hasDateConflict(roomId, date, nextDay, this.bookings, this.blockedDates);
      if (conflict.conflict) {
        throw new Error(`CONFLICT: ${conflict.reason}`);
      }
      const item: BlockedDate = { Date: date, RoomID: roomId, Reason: reason };
      this.blockedDates.push(item);
      this.log(user, 'adminAppend', `${date}:${roomId}`, `Blocked date (${reason})`);
      return item;
    }

    if (sheet === 'Rooms') {
      const roomNum = String(row.RoomNumber || '').trim() || String(100 + this.rooms.length + 1);
      const roomId = String(row.RoomID || `R${roomNum}`).trim();
      if (this.rooms.some((r) => r.RoomID === roomId)) {
        throw new Error(`CONFLICT: Room ${roomId} already exists.`);
      }
      const room = normalizeRoomRow({
        RoomID: roomId,
        RoomNumber: roomNum,
        Name: String(row.Name || 'New Room'),
        Type: String(row.Type || 'Non-AC'),
        Beds: String(row.Beds || ''),
        MaxGuests: row.MaxGuests as string | number | null,
        ListedPrice: parseNumber(row.ListedPrice, 0),
        OfferPrice: parseNumber(row.OfferPrice, 0),
        Taxes: parseNumber(row.Taxes, 0),
        Amenities: (row.Amenities as string | string[]) || [],
        Description: String(row.Description || ''),
        ImageURLs: (row.ImageURLs as string | string[]) || [],
        Active: parseBoolean(row.Active, true),
        SortOrder: parseNumber(row.SortOrder, this.rooms.length + 1),
      });
      this.rooms.push(room);
      this.log(user, 'adminAppend', roomId, `Added room ${room.Name}`);
      return room;
    }

    if (sheet === 'Settings') {
      const key = String(row.Key || '').trim();
      const val = String(row.Value ?? '');
      if (!key) throw new Error('Setting key is required');
      const existing = this.settings.find((s) => s.Key === key);
      if (existing) {
        existing.Value = val;
      } else {
        this.settings.push({ Key: key, Value: val });
      }
      this.log(user, 'adminAppend', key, `Added setting ${key}`);
      return { Key: key, Value: val };
    }

    throw new Error(`Cannot append to sheet ${sheet}`);
  }

  adminUpdate(
    sheet: string,
    id: string,
    fields: Record<string, unknown>,
    user: string,
    expectedLastUpdated?: string,
  ): unknown {
    const now = formatISTTimestamp();

    if (sheet === 'Inquiries') {
      const target = this.inquiries.find((i) => i.InquiryID === id);
      if (!target) throw new Error('Inquiry not found');
      if (expectedLastUpdated && target.LastUpdated !== expectedLastUpdated) {
        throw new Error('CONFLICT: Inquiry was updated by another session.');
      }
      if (fields.Status !== undefined) target.Status = fields.Status as Inquiry['Status'];
      if (fields.Notes !== undefined) target.Notes = String(fields.Notes);
      target.LastUpdated = now;
      this.log(user, 'adminUpdate', id, `Updated inquiry (${Object.keys(fields).join(', ')})`);
      return target;
    }

    if (sheet === 'Bookings') {
      const target = this.bookings.find((b) => b.BookingID === id);
      if (!target) throw new Error('Booking not found');
      const nextStatus = (fields.Status ?? target.Status) as Booking['Status'];
      const nextRoom = String(fields.RoomID ?? target.RoomID);
      const nextCheckIn = String(fields.CheckIn ?? target.CheckIn);
      const nextCheckOut = String(fields.CheckOut ?? target.CheckOut);
      if (nextStatus === 'Confirmed') {
        const conflict = hasDateConflict(
          nextRoom,
          nextCheckIn,
          nextCheckOut,
          this.bookings,
          this.blockedDates,
          target.BookingID,
        );
        if (conflict.conflict) {
          throw new Error(`CONFLICT: ${conflict.reason}`);
        }
      }
      Object.assign(target, {
        ...(fields.Status !== undefined ? { Status: nextStatus } : {}),
        ...(fields.PaymentStatus !== undefined
          ? { PaymentStatus: fields.PaymentStatus as Booking['PaymentStatus'] }
          : {}),
        ...(fields.RoomTotal !== undefined ? { RoomTotal: parseNumber(fields.RoomTotal) } : {}),
        ...(fields.Taxes !== undefined ? { Taxes: parseNumber(fields.Taxes) } : {}),
        ...(fields.Total !== undefined ? { Total: parseNumber(fields.Total) } : {}),
        ...(fields.Notes !== undefined ? { Notes: String(fields.Notes) } : {}),
      });
      this.log(user, 'adminUpdate', id, `Updated booking (${Object.keys(fields).join(', ')})`);
      return target;
    }

    if (sheet === 'Rooms') {
      const idx = this.rooms.findIndex((r) => r.RoomID === id);
      if (idx === -1) throw new Error('Room not found');
      const current = this.rooms[idx];
      const merged = normalizeRoomRow({
        RoomID: current.RoomID,
        RoomNumber: (fields.RoomNumber ?? current.RoomNumber) as string,
        Name: String(fields.Name ?? current.Name),
        Type: String(fields.Type ?? current.Type),
        Beds: String(fields.Beds ?? current.Beds),
        MaxGuests:
          fields.MaxGuests !== undefined
            ? (fields.MaxGuests as string | number | null)
            : current.MaxGuests,
        ListedPrice: (fields.ListedPrice ?? current.ListedPrice) as number,
        OfferPrice: (fields.OfferPrice ?? current.OfferPrice) as number,
        Taxes: (fields.Taxes ?? current.Taxes) as number,
        Amenities: (fields.Amenities ?? current.Amenities) as string | string[],
        Description: String(fields.Description ?? current.Description),
        ImageURLs: (fields.ImageURLs ?? current.ImageURLs) as string | string[],
        Active: fields.Active !== undefined ? (fields.Active as boolean | string) : current.Active,
        SortOrder: (fields.SortOrder ?? current.SortOrder) as number,
      });
      this.rooms[idx] = merged;
      this.log(user, 'adminUpdate', id, `Updated room ${merged.Name}`);
      return merged;
    }

    if (sheet === 'Reviews') {
      const target = this.reviews.find((r) => r.ReviewID === id);
      if (!target) throw new Error('Review not found');
      if (fields.Status !== undefined) target.Status = fields.Status as Review['Status'];
      if (fields.Text !== undefined) target.Text = String(fields.Text);
      this.log(user, 'adminUpdate', id, `Updated review (${Object.keys(fields).join(', ')})`);
      return target;
    }

    if (sheet === 'Settings') {
      const target = this.settings.find((s) => s.Key === id);
      if (!target) throw new Error('Setting key not found');
      target.Value = String(fields.Value ?? '');
      this.log(user, 'adminUpdate', id, `Updated setting ${id}`);
      return target;
    }

    throw new Error(`Cannot update sheet ${sheet}`);
  }

  adminDelete(sheet: string, match: Record<string, string>, user: string): { deleted: boolean } {
    if (sheet === 'BlockedDates') {
      const before = this.blockedDates.length;
      this.blockedDates = this.blockedDates.filter(
        (b) => !(b.Date === match.Date && b.RoomID === match.RoomID),
      );
      if (this.blockedDates.length === before) {
        throw new Error('Blocked date not found.');
      }
      this.log(user, 'adminDelete', `${match.Date}:${match.RoomID}`, 'Removed date block');
      return { deleted: true };
    }

    throw new Error(`Delete not allowed for sheet ${sheet}`);
  }
}

export const demoStore = new DemoStore();
