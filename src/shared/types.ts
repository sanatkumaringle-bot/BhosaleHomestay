// Shared domain types for Bhosale Holiday and Stay (used by Express server & React client)

export type InquiryType = 'Enquiry' | 'Booking Request';
export type InquirySource = 'Home search bar' | 'Book page' | 'Contact page' | 'Room page';
export type InquiryStatus = 'New' | 'Contacted' | 'Confirmed' | 'Cancelled' | 'Spam';

export type BookingStatus = 'Pending' | 'Confirmed' | 'Cancelled' | 'Completed';
export type PaymentStatus = 'Unpaid' | 'Advance Paid' | 'Paid';
export type ReviewStatus = 'Pending' | 'Approved' | 'Rejected';

export interface Room {
  RoomID: string;
  RoomNumber: string;
  Name: string;
  Type: 'AC' | 'Non-AC' | string;
  Beds: string;
  MaxGuests: number | null;
  ListedPrice: number;
  OfferPrice: number;
  Taxes: number;
  Amenities: string[];
  Description: string;
  ImageURLs: string[];
  Active: boolean;
  SortOrder: number;
}

export interface RawRoomRow {
  RoomID: string;
  RoomNumber: string | number;
  Name: string;
  Type: string;
  Beds: string;
  MaxGuests?: string | number | null;
  ListedPrice: string | number;
  OfferPrice: string | number;
  Taxes: string | number;
  Amenities: string | string[];
  Description: string;
  ImageURLs: string | string[];
  Active: boolean | string;
  SortOrder: string | number;
}

export interface PublicSettings {
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  checkin_time: string;
  checkout_time: string;
  about: string;
  cancellation_policy: string;
  rating: string;
  rating_count: string;
  show_menu: boolean;
}


export interface Review {
  ReviewID: string;
  CreatedAt: string;
  Name: string;
  City: string;
  StayMonth: string;
  Rating: number;
  Text: string;
  Status: ReviewStatus;
}

export interface UnavailableSlot {
  date: string; // yyyy-MM-dd
  roomId: string; // RoomID or "ALL"
}

export interface Inquiry {
  InquiryID: string;
  CreatedAt: string;
  Type: InquiryType;
  Name: string;
  Phone: string;
  Email: string;
  Message: string;
  CheckIn: string;
  CheckOut: string;
  Guests: number;
  RoomInterest: string;
  Source: InquirySource;
  Status: InquiryStatus;
  Notes: string;
  LastUpdated: string;
}

export interface Booking {
  BookingID: string;
  InquiryID: string;
  CreatedAt: string;
  Name: string;
  Phone: string;
  Email: string;
  RoomID: string;
  CheckIn: string;
  CheckOut: string;
  Nights: number;
  Guests: number;
  RoomTotal: number;
  Taxes: number;
  Total: number;
  PaymentStatus: PaymentStatus;
  Status: BookingStatus;
  Notes: string;
}

export interface BlockedDate {
  Date: string; // yyyy-MM-dd
  RoomID: string; // RoomID or "ALL"
  Reason: string;
}

export interface PublicApiEnvelope<T> {
  ok: boolean;
  data?: T;
  error?: string;
  stale?: boolean;
  notice?: string;
  demoMode?: boolean;
}

export interface PublicConfig {
  turnstileSiteKey: string | null;
  demoMode: boolean;
}

export interface PlatformListing {
  Platform: string;
  Rank: number;
  Rating: number | null;
  Reviews: number | null;
  Price: number | null;
  Taxes: number | null;
  PriceUpdated: string; // yyyy-MM-dd or empty
  URL: string;
  Active: boolean;
}

export interface RawPlatformRow {
  Platform?: string;
  Rank?: string | number;
  Rating?: string | number | null;
  Reviews?: string | number | null;
  Price?: string | number | null;
  Taxes?: string | number | null;
  PriceUpdated?: string | Date | null;
  URL?: string;
  Active?: boolean | string;
}

export interface SelectedStayParams {
  checkIn: string;
  checkOut: string;
  guests: number;
}

