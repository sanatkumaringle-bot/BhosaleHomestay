import { SITE_IMAGES } from './images';

/**
 * SINGLE SOURCE OF TRUTH FOR STATIC SECTION 4 FACTS
 * Dynamic values (rooms, prices, phone, WhatsApp, email, address, check-in/out, about,
 * cancellation policy, ratings, show_menu) ALWAYS come from the Google Sheet at runtime.
 */

export const HERO_TYPING_PHRASES = [
  'Relax at your Ratnagiri home stay',
  'Positive vibes, peaceful nights',
  '2.7 km from Mandavi Beach',
  'Comfort for every guest',
  'Welcome. Stay like family.',
] as const;

export const PROPERTY_FACTS = {
  name: 'Bhosale Holiday and Stay',
  tagline: 'Relax and positive-feeling stay for every kind of guest.',
  photoCount: 63,
  mandaviDistanceKm: '2.7 km',
  stationDistanceKm: '8.4 km',
  foodRating: '4.5',
  host: {
    name: 'Susmej',
    hostingSince: '2026',
    languages: 'English, Hindi, Marathi',
    replyTime: 'Replies within 6 hours',
    verified: true,
  },
} as const;

export type ExploreCategory = 'Beaches' | 'Forts' | 'Temples' | 'Orchards';

export interface ExplorePlace {
  id: string;
  name: string;
  category: ExploreCategory;
  distance: string;
  travelTime: string;
  tip: string;
  image: string;
  imageAlt: string;
  confirm?: boolean;
}

export const EXPLORE_PLACES: ExplorePlace[] = [
  {
    id: 'mandavi-beach',
    name: 'Mandavi Beach',
    category: 'Beaches',
    distance: '2.7 km drive',
    travelTime: '~8 min drive',
    tip: 'Visit before sunset for calm evening walks and views of Ratnadurg headland.',
    image: SITE_IMAGES.mandaviBeach.src,
    imageAlt: SITE_IMAGES.mandaviBeach.alt,
  },
  {
    id: 'bhatye-beach',
    name: 'Bhatye Beach',
    category: 'Beaches',
    distance: '~5 km [CONFIRM]',
    travelTime: '~12 min [CONFIRM]',
    tip: 'Wide, flat shoreline lined with casuarina trees, peaceful in the early morning.',
    image: SITE_IMAGES.mandaviBeach.src,
    imageAlt: 'Bhatye Beach coastal shoreline placeholder',
    confirm: true,
  },
  {
    id: 'ratnagiri-fort',
    name: 'Ratnagiri Fort (Ratnadurg)',
    category: 'Forts',
    distance: '~4 km [CONFIRM]',
    travelTime: '~12 min [CONFIRM]',
    tip: 'Walk the laterite ramparts for wide Arabian Sea views and the lighthouse.',
    image: SITE_IMAGES.exploreForts.src,
    imageAlt: 'Ratnagiri coastal fort headland placeholder',
    confirm: true,
  },
  {
    id: 'thibaw-palace',
    name: 'Thibaw Palace',
    category: 'Forts',
    distance: '~4.5 km [CONFIRM]',
    travelTime: '~15 min [CONFIRM]',
    tip: 'Historic laterite palace with a quiet sunset point overlooking Bhatye creek.',
    image: SITE_IMAGES.exploreOrchards.src,
    imageAlt: 'Historic Konkan architecture surroundings placeholder',
    confirm: true,
  },
  {
    id: 'ganpatipule',
    name: 'Ganpatipule Temple & Beach',
    category: 'Temples',
    distance: '~25 km [CONFIRM]',
    travelTime: '~45 min [CONFIRM]',
    tip: 'Start early for the scenic coastal Aare-Ware road drive along the sea.',
    image: SITE_IMAGES.exploreTemples.src,
    imageAlt: 'Konkan temple coastal greenery placeholder',
    confirm: true,
  },
  {
    id: 'jaigad',
    name: 'Jaigad Fort & Lighthouse',
    category: 'Forts',
    distance: '~40 km [CONFIRM]',
    travelTime: '~1 hr 10 min [CONFIRM]',
    tip: 'Pair with a Ganpatipule day trip for dramatic creek and sea cliffs.',
    image: SITE_IMAGES.exploreForts.src,
    imageAlt: 'Jaigad coastal cliffs placeholder',
    confirm: true,
  },
  {
    id: 'guhagar',
    name: 'Guhagar Coast & Orchards',
    category: 'Orchards',
    distance: '~85 km [CONFIRM]',
    travelTime: '~2 hr 15 min [CONFIRM]',
    tip: 'Known for serene white sands, coconut groves, and seasonal Alphonso farms.',
    image: SITE_IMAGES.exploreOrchards.src,
    imageAlt: 'Konkan orchard palms placeholder',
    confirm: true,
  },
];

export const NEARBY_EATERIES = [
  {
    name: 'Local Malvani Thali Kitchens (Ratnagiri Town)',
    note: 'Fresh seafood & vegetarian Konkan thalis [CONFIRM exact names & distances]',
    type: 'Dine-in & Takeaway',
  },
  {
    name: 'Mandavi Beach Road Cafes & Snacks',
    note: 'Evening tea, kokum sharbat, and coastal snacks near Mandavi [CONFIRM]',
    type: '2.7 km away',
  },
  {
    name: 'Food Delivery Apps & Local Parcels',
    note: 'Deliver directly to the homestay gate; enjoy meals comfortably on site.',
    type: 'Delivery available',
  },
];

export const HOUSE_RULES = [
  {
    title: 'Age & Valid ID',
    items: [
      'Primary guest must be 18 years or older.',
      'Original Aadhaar card or Driving Licence required at check-in.',
      'Local IDs are not accepted.',
    ],
    tone: 'neutral' as const,
  },
  {
    title: 'Guest Welcome Policy',
    items: [
      'Unmarried couples are warmly allowed.',
      'Male-only travelling groups are allowed.',
      'Host Susmej greets every guest in person (no self check-in).',
    ],
    tone: 'positive' as const,
  },
  {
    title: 'Food, Alcohol & Smoking',
    items: [
      'Outside food and food delivery are allowed.',
      'Alcohol: no restrictions on the premises.',
      'Smoking is allowed within the premises.',
    ],
    tone: 'positive' as const,
  },
  {
    title: 'Property Harmony',
    items: [
      'No private parties or events.',
      'No outside unregistered visitors in rooms.',
      'Pets are not allowed on the property.',
    ],
    tone: 'caution' as const,
  },
  {
    title: 'Accessibility',
    items: ['The homestay is not wheelchair accessible.'],
    tone: 'neutral' as const,
  },
];

// Max 8 FAQs — intentionally do not repeat rules, check-in times, or cancellation text shown above
export const PLAN_FAQS = [
  {
    q: 'How do I confirm my reservation?',
    a: 'Submit a booking request on our Book page. Host Susmej checks availability and confirms with you within 6 hours via WhatsApp or phone.',
  },
  {
    q: 'Do you offer parking for cars and motorbikes?',
    a: 'Yes, on-site parking is available for guest cars and motorbikes, with CCTV monitoring on the property.',
  },
  {
    q: 'Are room rates inclusive of meals?',
    a: 'All listed room rates are room-only for 2 adults. Outside food and local food deliveries are welcome.',
  },
  {
    q: 'What if I arrive from Ratnagiri Railway Station?',
    a: 'The homestay is 8.4 km from Ratnagiri Railway Station. Auto-rickshaws and local taxis are readily available outside the station.',
  },
  {
    q: 'Are there extra-guest charges for more than 2 adults?',
    a: 'Room prices shown are estimates for 2 adults. Final charges for extra guests are confirmed directly by host Susmej. [CONFIRM extra-guest charges]',
  },
  {
    q: 'Is power backup available during outages?',
    a: 'Yes, the property has power backup along with hot and cold water and room-controlled AC in deluxe rooms.',
  },
  {
    q: 'Which languages does the host speak?',
    a: 'Host Susmej speaks English, Hindi, and Marathi, and is happy to share local Ratnagiri travel tips.',
  },
];
