import type { Room } from './types';

// Placeholder room imagery (used only when live Sheet rooms cannot be reached or are empty)
const FALLBACK_ROOM_105_IMG = '/src/assets/images/room_economic_nonac_1795887976796.jpg';
const FALLBACK_ROOM_103_IMG = '/src/assets/images/room_deluxe_ac_group_1795887978356.jpg';
const FALLBACK_ROOM_101_IMG = '/src/assets/images/room_deluxe_mountain_1795887978974.jpg';
const FALLBACK_COURTYARD_IMG = '/src/assets/images/konkan_verandah_courtyard_1795887976377.jpg';

/**
 * Built-in fallback rooms — used ONLY when the Google Sheet cannot be reached,
 * times out, or returns an empty Rooms list.
 */
export const FALLBACK_ROOMS: Room[] = [
  {
    RoomID: 'R105',
    RoomNumber: '105',
    Name: 'Economic Non-AC Room',
    Type: 'Non-AC',
    Beds: '1 Queen Bed · Up to 2 guests',
    MaxGuests: 2,
    ListedPrice: 1250,
    OfferPrice: 1038,
    Taxes: 119,
    Amenities: ['Parking', 'CCTV', 'Safe', 'Balcony', 'Power backup', 'Hot and cold water', 'Towels'],
    Description:
      'Quiet ground-level room with 1 queen bed (up to 2 guests), safe, balcony, power backup, and hot and cold water.',
    ImageURLs: [FALLBACK_ROOM_105_IMG, FALLBACK_COURTYARD_IMG],
    Active: true,
    SortOrder: 1,
  },
  {
    RoomID: 'R103',
    RoomNumber: '103',
    Name: 'Deluxe AC Room',
    Type: 'AC',
    Beds: '6 Single Beds',
    MaxGuests: null,
    ListedPrice: 3350,
    OfferPrice: 2781,
    Taxes: 319,
    Amenities: [
      'Parking',
      'Air conditioning',
      'CCTV',
      'Safe',
      'Balcony',
      'Hot and cold water',
      'Power backup',
      'Towels',
    ],
    Description:
      'Spacious AC room with 6 single beds, air conditioning, safe, balcony, and hot and cold water.',
    ImageURLs: [FALLBACK_ROOM_103_IMG, FALLBACK_COURTYARD_IMG],
    Active: true,
    SortOrder: 2,
  },
  {
    RoomID: 'R101',
    RoomNumber: '101',
    Name: 'Deluxe AC Room (Mountain View)',
    Type: 'AC',
    Beds: '6 Single Beds · 2 Attached Bathrooms',
    MaxGuests: null,
    ListedPrice: 3350,
    OfferPrice: 2781,
    Taxes: 319,
    Amenities: [
      'Parking',
      'Air conditioning',
      'CCTV',
      'Safe',
      'Balcony',
      'Hot and cold water',
      'Power backup',
      'Towels',
    ],
    Description:
      'Mountain-view AC room with 6 single beds, 2 attached bathrooms, air conditioning, safe, balcony, and hot and cold water.',
    ImageURLs: [FALLBACK_ROOM_101_IMG, FALLBACK_COURTYARD_IMG],
    Active: true,
    SortOrder: 3,
  },
];
