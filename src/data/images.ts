/**
 * SINGLE CENTRAL IMAGE MANIFEST (non-room images)
 * Room photos come from the Google Sheet `Rooms` tab `ImageURLs` column.
 *
 * IMPORTANT: All paths below are PLACEHOLDER images until replaced with real
 * Bhosale Holiday and Stay property photography. Never present placeholders as actual rooms.
 */

export const SITE_IMAGES = {
  // Real property hero photo — misty Ratnagiri morning with palms and red-roof homestay
  hero: {
    src: '/images/hero-home.jpg',
    srcSet: '/images/hero-home-mobile.jpg 480w, /images/hero-home.jpg 600w',
    sizes: '100vw',
    alt: 'Misty Ratnagiri morning at Bhosale Holiday and Stay with coconut palms on the left and the two-storey homestay house with balcony and red roof on the right',
    width: 600,
    height: 450,
    isPlaceholder: false,
  },
  // PLACEHOLDER — Home "More Than a Stay" & About verandah courtyard
  courtyard: {
    src: '/src/assets/images/konkan_verandah_courtyard_1795887976377.jpg',
    alt: 'Shaded Konkan homestay verandah with terracotta tiled roof and tropical courtyard (placeholder photo)',
    width: 1200,
    height: 900,
    isPlaceholder: true,
  },
  // PLACEHOLDER — Explore Mandavi Beach & Ratnagiri coastline
  mandaviBeach: {
    src: '/src/assets/images/mandavi_beach_ratnagiri_1795887979402.jpg',
    alt: 'Golden sunset over Mandavi Beach in Ratnagiri with coastal headland view (placeholder photo)',
    width: 1600,
    height: 900,
    isPlaceholder: true,
  },
  // PLACEHOLDER — Fallback thumbnails for Explore cards (reuses local generated coastal imagery so nothing breaks offline)
  exploreForts: {
    src: '/src/assets/images/mandavi_beach_ratnagiri_1795887979402.jpg',
    alt: 'Coastal Ratnagiri headland and Arabian Sea shoreline near historic forts (placeholder photo)',
    width: 1600,
    height: 900,
    isPlaceholder: true,
  },
  exploreOrchards: {
    src: '/src/assets/images/konkan_homestay_hero_1795887976023.jpg',
    alt: 'Lush Konkan palms and orchard greenery around Ratnagiri (placeholder photo)',
    width: 1600,
    height: 900,
    isPlaceholder: true,
  },
  exploreTemples: {
    src: '/src/assets/images/konkan_verandah_courtyard_1795887976377.jpg',
    alt: 'Peaceful Konkan architectural eaves and flowering garden (placeholder photo)',
    width: 1200,
    height: 900,
    isPlaceholder: true,
  },
  // PLACEHOLDER — Fallback room image if a Sheet row has no ImageURLs yet
  roomFallback: {
    src: '/src/assets/images/room_economic_nonac_1795887976796.jpg',
    alt: 'Illustrative bright coastal homestay bedroom with balcony (placeholder photo)',
    width: 1200,
    height: 900,
    isPlaceholder: true,
  },
} as const;
