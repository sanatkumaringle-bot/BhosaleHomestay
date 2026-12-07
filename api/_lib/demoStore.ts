import type {
  BlockedDate,
  Booking,
  Inquiry,
  PlatformListing,
  PublicSettings,
  Review,
  Room,
  UnavailableSlot,
} from '../../src/shared/types.js';
import {
  expandStayDates,
  formatISTTimestamp,
  getTodayIST,
  hasDateConflict,
} from '../../src/shared/validation.js';
import { FALLBACK_ROOMS } from '../../src/shared/fallbackRooms.js';
import { FALLBACK_PLATFORMS } from '../../src/shared/platforms.js';

export { FALLBACK_ROOMS };

export const FALLBACK_PUBLIC_SETTINGS: PublicSettings = {
  phone: '+91 82757 52262',
  whatsapp: '918275752262',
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
  rooms: Room[] = FALLBACK_ROOMS.map((r) => ({
    ...r,
    Amenities: [...r.Amenities],
    ImageURLs: [...r.ImageURLs],
  }));

  settings: PublicSettings = {
    phone: '+91 82757 52262',
    whatsapp: '918275752262',
    email: 'stay@bhosaleholiday.example',
    address: 'Near Mandavi Beach Road, Ratnagiri, Maharashtra 415612 [CONFIRM]',
    checkin_time: '12:00 PM',
    checkout_time: '10:00 AM',
    about:
      'Bhosale Holiday and Stay is a family-hosted coastal homestay in Ratnagiri, 2.7 km from Mandavi Beach, offering clean private rooms and personal host care. [CONFIRM]',
    cancellation_policy:
      'Bookings are non-refundable and cannot be cancelled free of charge once confirmed.',
    rating: '4.2',
    rating_count: '23',
    show_menu: false,
  };

  inquiries: Inquiry[] = [];

  bookings: Booking[] = [
    {
      BookingID: 'BKG-2026-0012',
      InquiryID: 'INQ-2026-0138',
      CreatedAt: hoursAgoIST(20),
      Name: 'Dr. Milind Joshi',
      Phone: '8275752262',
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
      Notes: '',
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
  ];

  getPublicSettings(): PublicSettings {
    return { ...this.settings };
  }

  getActiveRooms(): Room[] {
    return this.rooms
      .filter((r) => r.Active)
      .sort((a, b) => a.SortOrder - b.SortOrder);
  }

  getActivePlatforms(): PlatformListing[] {
    return FALLBACK_PLATFORMS.map((p) => ({ ...p }));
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
}

export const demoStore = new DemoStore();
