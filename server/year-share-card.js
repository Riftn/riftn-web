import { postCardData, plainPostText, profileCardData, wrapBold, textWidth } from './post-share-card.js';
import { publicProfileBadges } from './post-share-details.js';

export const YEAR_CARD_VERSION = 'v2';
const DIGITS = 4;
/** Pictures looked at before four are chosen: enough to skip dark and repeated ones. */
export const YEAR_CANDIDATES = 20;

export function yearShareImageUrl(handle, year) {
  return `https://riftn.com/_og/year/${YEAR_CARD_VERSION}/${encodeURIComponent(handle)}/${year}.png`;
}

/** What a stranger may see of someone's year: name, picture, badge and the pictures of their open posts. */
export function yearCardData(account, posts, year, price) {
  const profile = profileCardData(account);
  if (!profile) return null;
  const address = String(account.address || '').toLowerCase();
  const seen = new Set();
  const pictures = account.isPrivate === true || !address ? [] : (Array.isArray(posts) ? posts : [])
    .filter((post) => String(post?.minter || '').toLowerCase() === address && String(post.createdAt || '').startsWith(String(year)))
    .map(postCardData)
    .filter((post) => post?.media && !seen.has(post.media.url) && seen.add(post.media.url))
    .sort((a, b) => b.views - a.views || Number(b.tokenId) - Number(a.tokenId))
    .slice(0, YEAR_CANDIDATES).map((post) => post.media.url);
  const written = plainPostText(profile.name).replace(/\n/g, ' ');
  // The card's font draws these scripts only; any other name would come out as empty boxes.
  const name = /[^\P{L}\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}]/u.test(written) ? `@${profile.handle}` : written;
  const badge = publicProfileBadges(account, null, price).find(({ kind }) => kind === 'staking') || null;
  return { year: String(year), handle: profile.handle, name, avatar: profile.avatar, badge, pictures };
}

const THUMB = 12;

/** Every candidate squeezed whole into a small square in one row, so the renderer can say how light each one is. */
export function yearThumbsSvg(images) {
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${images.length * THUMB}" height="${THUMB}">${images.map((uri, i) =>
    `<svg x="${i * THUMB}" width="${THUMB}" height="${THUMB}"><image width="${THUMB}" height="${THUMB}" preserveAspectRatio="none" xlink:href="${uri}"/></svg>`).join('')}</svg>`;
}

/** How a square of the row looks: its light, and whether a digit cut from it would stand out on black. */
function look(images, pixels, i) {
  const light = [];
  let colour = 0;
  for (let y = 0; y < THUMB; y += 1) for (let x = 0; x < THUMB; x += 1) {
    const at = (y * images.length * THUMB + i * THUMB + x) * 4;
    const [r, g, b] = [pixels[at], pixels[at + 1], pixels[at + 2]];
    light.push((r * .299 + g * .587 + b * .114) / 255);
    colour += (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
  }
  const cells = light.length;
  const mean = light.reduce((sum, v) => sum + v, 0) / cells;
  const spread = Math.sqrt(light.reduce((sum, v) => sum + (v - mean) ** 2, 0) / cells);
  const dark = light.filter((v) => v < .2).length / cells;
  // A black band across the top or bottom would cut the digit short.
  const band = (from) => light.slice(from, from + THUMB).every((v) => v < .12);
  return { light, spread, reads: mean >= .3 && mean <= .88 && dark <= .4 && !band(0) && !band(cells - THUMB), score: colour / cells - dark - Math.abs(mean - .55) };
}

/**
 * The four pictures that make the best digits on a dark card, the brightest and most
 * colourful first. Dark, near-white, blank and repeated ones are passed over; fewer than
 * four means one picture runs through all the digits instead.
 */
export function pickYearPictures(images, pixels) {
  const kept = [];
  images.map((uri, i) => ({ uri, ...look(images, pixels, i) }))
    .filter(({ reads, spread }) => reads && spread >= .04)
    .sort((a, b) => b.score - a.score)
    .forEach((one) => {
      if (!kept.some((other) => other.light.reduce((sum, v, n) => sum + Math.abs(v - one.light[n]), 0) / one.light.length < .06)) kept.push(one);
    });
  return kept.length < DIGITS ? [] : kept.slice(0, DIGITS).map(({ uri }) => uri);
}

/** Whether one picture can run through all four digits. */
export const yearPictureReads = (image, pixels) => look([image], pixels, 0).reads;

const escape = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
const LEFT = 56;
const RIGHT = 1144;
const SLOT = (RIGHT - LEFT) / DIGITS;
const BASE = 462;

const NAME_X = LEFT + 104;

/** "Araf's year on Riftn", as large as fits. A long name gives way, never the sentence. */
function yearWords(data) {
  const tail = "'s year on Riftn";
  const room = (size) => 780 - textWidth(tail, size) * 1.07;
  let size = 50;
  while (size > 36 && wrapBold(data.name, size, room(size), 1)[0] !== data.name) size -= 2;
  const name = wrapBold(data.name, size, room(size), 1)[0] || wrapBold(`@${data.handle}`, size, room(size), 1)[0];
  return { name, size, svg: `<text x="${NAME_X}" y="${544 + size * .36}" font-family="Manrope" font-size="${size}" font-weight="700" letter-spacing="-1" fill="#fff">${escape(name + tail)}</text>` };
}

/** Only the words, so the renderer can measure where they end and the badge can sit right after them. */
export function yearWordsSvg(data) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">${yearWords(data).svg}</svg>`;
}

/** The year in giant digits cut out of the person's own pictures, their name under it. */
export function renderYearCardSvg(data, { logo, avatar = '', art = '', badge = null, pictures = [], wordsEnd = 0 }) {
  const own = pictures.length === DIGITS;
  // One picture for all four: Riftn's own where theirs would leave the digits dark.
  const through = art || avatar;
  const back = own ? pictures[0] : through;
  const digits = Array.from(data.year);
  // Nudged so the first and last digit meet the card's margins; the stroke is the extra weight the font file lacks.
  const glyph = (digit, i) => `<text x="${LEFT + SLOT * (i + .5) - 13 + i * 7.7}" y="${BASE}" text-anchor="middle" font-family="Manrope" font-weight="700" font-size="466" fill="#fff" stroke="#fff" stroke-width="12">${digit}</text>`;
  const cuts = own
    ? digits.map((digit, i) => `<mask id="d${i}" maskUnits="userSpaceOnUse" x="0" y="0" width="1200" height="630">${glyph(digit, i)}</mask>`).join('')
    : `<mask id="d" maskUnits="userSpaceOnUse" x="0" y="0" width="1200" height="630">${digits.map(glyph).join('')}</mask>`;
  const fill = own
    ? digits.map((_, i) => `<g mask="url(#d${i})"><rect x="${LEFT + SLOT * i - 20}" y="100" width="${SLOT + 40}" height="380" fill="#25262c"/><svg x="${LEFT + SLOT * i - 10}" y="104" width="${SLOT + 20}" height="372"><image width="${SLOT + 20}" height="372" preserveAspectRatio="xMidYMid slice" xlink:href="${pictures[i]}"/></svg><rect width="1200" height="630" fill="#fff" fill-opacity=".09"/></g>`).join('')
    : `<g mask="url(#d)"><rect width="1200" height="630" fill="#f4f4f6"/>${through ? `<svg x="${LEFT - 10}" y="104" width="${RIGHT - LEFT + 20}" height="372"><image width="${RIGHT - LEFT + 20}" height="372" preserveAspectRatio="xMidYMid slice" xlink:href="${through}"/>${art ? `<image width="${RIGHT - LEFT + 20}" height="372" preserveAspectRatio="xMidYMid slice" opacity=".55" style="mix-blend-mode:screen" xlink:href="${art}"/>` : ''}</svg>` : ''}</g>`;
  const words = yearWords(data);
  const initials = Array.from(words.name.replace(/^@/, '')).slice(0, 2).join('').toUpperCase();
  const face = avatar
    ? `<image x="${LEFT}" y="502" width="84" height="84" preserveAspectRatio="xMidYMid slice" clip-path="url(#face)" xlink:href="${avatar}"/>`
    : `<rect x="${LEFT}" y="502" width="84" height="84" rx="16" fill="#25262c"/><text x="${LEFT + 42}" y="555" text-anchor="middle" font-size="30" font-weight="700" fill="#dedee3">${escape(initials)}</text>`;
  const badgeArt = badge && wordsEnd ? (() => {
    const [l, t, r, b] = badge.bounds;
    const h = 52;
    return `<svg data-year-badge="${escape(badge.name)}" x="${wordsEnd + 18}" y="518" width="${h * (r - l) / (b - t)}" height="${h}" viewBox="${l} ${t} ${r - l} ${b - t}"><image width="${badge.canvas}" height="${badge.canvas}" xlink:href="${badge.uri}"/></svg>`;
  })() : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="630" viewBox="0 0 1200 630" data-look="year" data-pictures="${own ? 'posts' : art ? 'art' : avatar ? 'avatar' : 'none'}">
  <defs>
    <filter id="soft" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="60"/></filter>
    <clipPath id="face"><rect x="${LEFT}" y="502" width="84" height="84" rx="16"/></clipPath>
    ${cuts}
  </defs>
  <rect width="1200" height="630" fill="#060607"/>
  ${back ? `<g opacity="${own ? .24 : .34}"><image x="-120" y="-120" width="1440" height="870" preserveAspectRatio="xMidYMid slice" filter="url(#soft)" xlink:href="${back}"/></g>` : ''}
  ${logo ? `<image data-brand="riftn-wordmark" x="${LEFT}" y="42" width="115" height="34" xlink:href="${logo}"/>` : ''}
  ${fill}
  ${face}
  <g font-family="Manrope">
    ${words.svg}
    ${badgeArt}
    <text x="${RIGHT}" y="553" text-anchor="end" font-size="26" font-weight="500" fill="#d3d4d9">See yours</text>
  </g>
</svg>`;
}
