/**
 * Hand-picked logos for stations whose directory favicon is missing or poor.
 *
 * @module components/app/radio/radio-logos
 */

// Radio station logos — served from /public/radio/ so they are NOT bundled into JS
// and only fetched by the browser when an <img> renders them (lazy by default).
const CUSTOM_LOGOS: Record<string, string> = {
  'reyfm': '/radio/reyfm-logo.jpg',
  'rey fm': '/radio/reyfm-logo.jpg',
  'lofi 24': '/radio/lofi247-logo.jpg',
  'lofi girl': '/radio/lofi247-logo.jpg',
  'lofi hip hop': '/radio/lofi247-logo.jpg',
  'moe wifi': '/radio/moewifi-logo.jpg',
  'moewifi': '/radio/moewifi-logo.jpg',
  'moe lofi': '/radio/moewifi-logo.jpg',
  'nia radio': '/radio/nia-lofi-logo.jpg',
  'nia lofi': '/radio/nia-lofi-logo.jpg',
  'nightwave plaza': '/radio/nightwave-plaza-logo.jpg',
  'nightwave': '/radio/nightwave-plaza-logo.jpg',
};

export function getCustomLogo(stationName: string): string | null {
  const nameLower = stationName.toLowerCase();
  for (const [pattern, logo] of Object.entries(CUSTOM_LOGOS)) {
    if (nameLower.includes(pattern)) {
      return logo;
    }
  }
  return null;
}
