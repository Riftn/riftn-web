import { textWidth } from './post-share-card.js';
import { MANROPE_CAP, BADGE_BETWEEN, BADGE_GAP, placeNameBadge } from '../src/lib/name-badge-layout.ts';

const escape = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
const ARABIC = /\p{sc=Arabic}/u;
const NEW_CHIP = 2; // em

/** The smallest drawn copy that still covers `size`: shrinking a big one in a single step leaves ragged edges. */
const artFor = (badge, size) => (badge.copies ?? []).filter((copy) => copy.size >= size).sort((a, b) => a.size - b.size)[0]?.uri ?? badge.uri;

/** How much room the badges take after a name of this size. */
export function nameBadgesWidth(badges, size) {
  return drawNameBadges(badges, { x: 0, baseline: 0, size }).end;
}

/** The badges after a name that ends at `x`. The only code that places one on a share picture. */
export function drawNameBadges(badges, { x, baseline, size }) {
  if (!badges.length) return { svg: '', end: x };
  const cap = size * MANROPE_CAP;
  let at = x + size * BADGE_GAP;
  const svg = badges.map((badge) => {
    const left = at;
    if (badge.kind === 'new') {
      at += size * (NEW_CHIP + BADGE_BETWEEN);
      const h = cap * 1.2;
      const y = baseline - cap / 2 - h / 2;
      return `<g data-profile-badge="New"><rect x="${left}" y="${y}" width="${size * NEW_CHIP}" height="${h}" rx="${size * .2}" fill="#000" fill-opacity=".4" stroke="#fff" stroke-opacity=".3"/><text x="${left + size * NEW_CHIP / 2}" y="${baseline - cap / 2 + size * .18}" text-anchor="middle" font-size="${size / 2}" fill="#e2e3e8">New</text></g>`;
    }
    const spot = placeNameBadge(badge, cap, left, baseline);
    at += spot.width + size * BADGE_BETWEEN;
    return `<image data-profile-badge="${escape(badge.name)}" x="${spot.x}" y="${spot.y}" width="${spot.size}" height="${spot.size}" xlink:href="${artFor(badge, spot.size)}"/>`;
  }).join('');
  return { svg, end: at - size * BADGE_BETWEEN };
}

/** Only for a name with nothing after it: close enough to know when to shorten it. */
export const roughRuler = (text, attrs = '') => textWidth(text, Number(/font-size="([\d.]+)"/.exec(attrs)?.[1]) || 16) * 1.02;

/**
 * A name with its badges, cut with "…" when it is longer than `room`. `measure`
 * is the renderer's own ruler (see textRuler in resvg.js): a guessed width puts
 * the badge inside the last letter of one name and far from the next.
 */
export function nameWithBadges({ name, badges = [], x, baseline, size, room, measure = roughRuler, attrs = '', suffix = '' }) {
  if (badges.length && measure === roughRuler) throw new TypeError('A name with badges is measured, never guessed');
  const extra = `font-size="${size}" font-weight="700"${ARABIC.test(name) ? ' font-family="Noto Sans Arabic"' : ''}${attrs}`;
  const chars = Array.from(name);
  const say = (n) => (n >= chars.length ? name : `${chars.slice(0, n).join('').trimEnd()}…`) + suffix;
  let shown = say(chars.length);
  let width = measure(shown, extra);
  if (width > room) {
    let low = 0;
    let high = chars.length - 1;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (measure(say(middle), extra) <= room) low = middle; else high = middle - 1;
    }
    shown = say(low);
    width = measure(shown, extra);
  }
  const row = drawNameBadges(badges, { x: x + width, baseline, size });
  return { shown, end: row.end, svg: `<text x="${x}" y="${baseline}" ${extra}>${escape(shown)}</text>${row.svg}` };
}
