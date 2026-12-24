import { postCardData, plainPostText, profileCardData, wrapBold, textWidth } from './post-share-card.js';
import { publicProfileBadges } from './post-share-details.js';

export const YEAR_CARD_VERSION = 'v4';
const DIGITS = 4;
/** Pictures looked at before four are chosen: enough to skip dark and repeated ones. */
export const YEAR_CANDIDATES = 20;

export function yearShareImageUrl(handle, year) {
  return `https://riftn.com/_og/year/${YEAR_CARD_VERSION}/${encodeURIComponent(handle)}/${year}.png`;
}

/** Off until the person switches their link picture on for that year. */
export function yearIsShared(account, year) {
  return Array.isArray(account?.sharedYears) && account.sharedYears.includes(Number(year));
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

/** Characters across and down the card, as the scene files in public/year were drawn. */
const GRID = [134, 42];

/**
 * What shows through the digits, one dot per character: four pictures, one of them through
 * all four, or the wrap up's green for someone whose pictures would leave them dark.
 */
export function yearFillSvg(pictures) {
  const wide = RIGHT - LEFT + 20;
  const each = pictures.length === DIGITS ? SLOT : wide;
  const body = pictures.length
    ? pictures.map((uri, i) => `<svg x="${LEFT - 10 + each * i}" y="104" width="${each}" height="380"><image width="${each}" height="380" preserveAspectRatio="xMidYMid slice" xlink:href="${uri}"/></svg>`).join('') + '<rect width="1200" height="630" fill="#fff" fill-opacity=".14"/>'
    : '<rect width="1200" height="630" fill="url(#g)"/>';
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${GRID[0]}" height="${GRID[1]}" viewBox="0 0 ${GRID[0] * 9} ${GRID[1] * 15}" preserveAspectRatio="none"><defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="60" y1="100" x2="230" y2="260" spreadMethod="reflect"><stop stop-color="#35f07a"/><stop offset="1" stop-color="#eafff0"/></linearGradient></defs><rect width="1206" height="630" fill="#35f07a"/>${body}</svg>`;
}

/**
 * The year in giant digits made of characters, over the first page of the wrap up, their name
 * under it. `ink` holds the shape of every character in the digits, `fill` their colours.
 */
export function renderYearCardSvg(data, { logo, avatar = '', back = '', ink = '', fill = '', look: from = 'none', badge = null, wordsEnd = 0 }) {
  const digits = ink && fill
    ? `<mask id="ink" maskUnits="userSpaceOnUse" x="0" y="0" width="1200" height="630"><image width="1200" height="630" xlink:href="${ink}"/></mask><g mask="url(#ink)"><image width="${GRID[0] * 9}" height="${GRID[1] * 15}" preserveAspectRatio="none" image-rendering="optimizeSpeed" xlink:href="${fill}"/></g>`
    // Nudged so the first and last digit meet the card's margins.
    : Array.from(data.year).map((digit, i) => `<text x="${LEFT + SLOT * (i + .5) - 13 + i * 7.7}" y="${BASE}" text-anchor="middle" font-family="Manrope" font-weight="700" font-size="466" fill="#35f07a">${digit}</text>`).join('');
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
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="630" viewBox="0 0 1200 630" data-look="year" data-pictures="${from}">
  <defs>
    <clipPath id="face"><rect x="${LEFT}" y="502" width="84" height="84" rx="16"/></clipPath>
  </defs>
  <rect width="1200" height="630" fill="#000"/>
  ${back ? `<image width="1200" height="630" xlink:href="${back}"/>` : ''}
  ${logo ? `<image data-brand="riftn-wordmark" x="${LEFT}" y="42" width="115" height="34" xlink:href="${logo}"/>` : ''}
  ${digits}
  ${face}
  <g font-family="Manrope">
    ${words.svg}
    ${badgeArt}
    <text x="${RIGHT}" y="553" text-anchor="end" font-size="26" font-weight="700" fill="#35f07a">See yours</text>
  </g>
</svg>`;
}
