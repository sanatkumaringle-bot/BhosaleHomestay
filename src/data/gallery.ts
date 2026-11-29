/**
 * SINGLE EDITABLE GALLERY FILE
 * Replace these placeholder items with real property photos of Bhosale Holiday and Stay (63 property photos).
 */

export type GalleryCategory = 'Rooms' | 'Property' | 'Surroundings';

export interface GalleryItem {
  id: string;
  src: string;
  alt: string;
  category: GalleryCategory;
  caption: string;
  polaroid?: boolean;
  tiltDeg?: number;
  width: number;
  height: number;
}

// PLACEHOLDER PHOTOS — replace with real property photography before launch
export const GALLERY_ITEMS: GalleryItem[] = [
  {
    id: 'gal-1',
    src: '/src/assets/images/konkan_homestay_hero_1795887976023.jpg',
    alt: 'Coastal homestay exterior surrounded by coconut palms at sunset (placeholder photo)',
    category: 'Property',
    caption: 'Golden hour palms (placeholder)',
    polaroid: true,
    tiltDeg: -2.5,
    width: 1600,
    height: 900,
  },
  {
    id: 'gal-2',
    src: '/src/assets/images/room_economic_nonac_1795887976796.jpg',
    alt: 'Bright bedroom with queen bed and palm-view balcony (placeholder photo)',
    category: 'Rooms',
    caption: 'Room 105 · Economic Non-AC (placeholder)',
    width: 1200,
    height: 900,
  },
  {
    id: 'gal-3',
    src: '/src/assets/images/mandavi_beach_ratnagiri_1795887979402.jpg',
    alt: 'Evening sunset along Mandavi Beach coastline in Ratnagiri (placeholder photo)',
    category: 'Surroundings',
    caption: 'Mandavi Beach, 2.7 km away',
    polaroid: true,
    tiltDeg: 2.2,
    width: 1600,
    height: 900,
  },
  {
    id: 'gal-4',
    src: '/src/assets/images/konkan_verandah_courtyard_1795887976377.jpg',
    alt: 'Shaded Konkan verandah seating overlooking garden greenery (placeholder photo)',
    category: 'Property',
    caption: 'Quiet morning verandah (placeholder)',
    width: 1200,
    height: 900,
  },
  {
    id: 'gal-5',
    src: '/src/assets/images/room_deluxe_ac_group_1795887978356.jpg',
    alt: 'Spacious family room with single beds, AC, and balcony view (placeholder photo)',
    category: 'Rooms',
    caption: 'Room 103 · Deluxe AC (placeholder)',
    polaroid: true,
    tiltDeg: -1.8,
    width: 1200,
    height: 900,
  },
  {
    id: 'gal-6',
    src: '/src/assets/images/room_deluxe_mountain_1795887978974.jpg',
    alt: 'Mountain-facing balcony suite with sunrise hills view (placeholder photo)',
    category: 'Rooms',
    caption: 'Room 101 · Mountain View (placeholder)',
    width: 1200,
    height: 900,
  },
  {
    id: 'gal-7',
    src: '/src/assets/images/mandavi_beach_ratnagiri_1795887979402.jpg',
    alt: 'Arabian Sea waves and coastal headland near Ratnagiri Fort (placeholder photo)',
    category: 'Surroundings',
    caption: 'Arabian Sea breeze at dusk',
    width: 1600,
    height: 900,
  },
  {
    id: 'gal-8',
    src: '/src/assets/images/konkan_verandah_courtyard_1795887976377.jpg',
    alt: 'Tropical hibiscus flowers along laterite courtyard walkway (placeholder photo)',
    category: 'Property',
    caption: 'Red earth & coastal blooms (placeholder)',
    polaroid: true,
    tiltDeg: 2.8,
    width: 1200,
    height: 900,
  },
];
