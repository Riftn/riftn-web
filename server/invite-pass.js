import qrcode from 'qrcode-generator';
import { DEFAULT_PASS, PASS_STYLES, passStyle, backgroundId, withPass } from '../src/lib/guestPass.ts';
import { renderBackground } from './invite-backgrounds.js';
import { profileBadgeRow, textWidth } from './post-share-card.js';

const paper = '#ffffff';
const ink = '#080808';
const escape = value => String(value).replace(/[\x00-\x1f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const text = (value, x, y, size, extra = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" ${extra}>${escape(value)}</text>`;
const center = 'text-anchor="middle"';
const small = 'font-weight="500"';
const image = (uri, x, y, w, h, fit = 'slice') =>
  `<image x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid ${fit}" xlink:href="${uri}"/>`;

function fit(value, length) {
  const chars = Array.from(value);
  return chars.length <= length ? value : chars.slice(0, length - 1).join('') + '…';
}

// A four-module quiet zone is part of the available space. Integer edges
// keep even the smallest QR crisp when the card is shared at full size.
function qrPath(code, style, cx, cy, space) {
  const qr = qrcode(0, 'M');
  qr.addData(withPass('https://riftn.com/r/' + code, style.id, style.background));
  qr.make();
  const count = qr.getModuleCount();
  const step = Math.floor(space / (count + 8));
  const x = Math.round(cx - count * step / 2);
  const y = Math.round(cy - count * step / 2);
  let d = '';
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.isDark(r, c)) d += `M${x + c * step} ${y + r * step}h${step}v${step}h-${step}Z`;
    }
  }
  return `<path d="${d}"/>`;
}

function signature({ name, username }, avatar, badges, x, y, size, right) {
  const r = size / 2;
  const cx = x + r;
  const cy = y + r;
  const left = x + size * 1.23;
  const baseline = cy + size * (username ? -.05 : .16);
  const font = size * .45;
  const scale = font / 22;
  const row = profileBadgeRow(badges, 0, 27);
  const available = right - left - row.end * scale - 12;
  let length = 20;
  while (length > 1 && textWidth(fit(name, length), font) * 1.07 > available) length--;
  const label = fit(name, length);
  const badgeX = left + textWidth(label, font) * 1.07 + 8;
  const photo = avatar ? image(avatar, x, y, size, size)
    : text(Array.from(name)[0].toUpperCase(), cx, cy + size * .16, size * .45, center);
  return `<defs><clipPath id="portrait"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath></defs>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="#242424"/>
    <g clip-path="url(#portrait)">${photo}</g>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2"/>
    ${text(label, left, baseline, font)}
    <g transform="translate(${badgeX} ${baseline - 19 * scale}) scale(${scale})">${row.svg}</g>
    ${username ? text('@' + fit(username, 25), left, cy + size * .35, size * .34, small) : ''}`;
}

const repeat = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join('');
const rule = (d, stroke = ink, width = 1) => `<path d="${d}" stroke="${stroke}" stroke-width="${width}" fill="none"/>`;
const star = (x, y, scale) => `<path transform="translate(${x} ${y}) scale(${scale})" d="M0 -24Q2 -2 24 0Q2 2 0 24Q-2 2 -24 0Q-2 -2 0 -24"/>`;
const metal = 'url(#metal)';
const stock = style => style.id === 'steel' ? metal : style.dark ? 'url(#graphite)' : paper;
const foil = `<linearGradient id="metal" x2="1" y2=".38">
  <stop stop-color="#999"/><stop offset=".18" stop-color="#eee"/><stop offset=".36" stop-color="#fff"/>
  <stop offset=".63" stop-color="#aaa"/><stop offset=".84" stop-color="#eee"/><stop offset="1" stop-color="#aaa"/>
</linearGradient>
<linearGradient id="graphite" x2=".8" y2="1">
  <stop stop-color="#343434"/><stop offset=".42" stop-color="#060606"/><stop offset=".7" stop-color="#181818"/><stop offset="1" stop-color="#030303"/>
</linearGradient>`;

function scan(code, style, cx, cy, size) {
  return `<g fill="${ink}"><rect x="${cx - size / 2}" y="${cy - size / 2}" width="${size}" height="${size}" fill="#fff"/>${qrPath(code, style, cx, cy, size)}</g>`;
}

function widePass(code, style) {
  const title = (y, size = 27) => text('GUEST PASS', 142, y, size, center + ' letter-spacing="2"');
  const join = (y, size = 26) => text('Scan to join', 142, y, size, center);
  const qr = (y, x = 142, size = 228) => scan(code, style, x, y, size);
  const frame = (y, color) => rule(`M18 ${y - 97}v-27h27M239 ${y - 124}h27v27M18 ${y + 97}v27h27M239 ${y + 124}h27v-27`, color, 3);
  const serial = (y, x = 142, width = 226) => {
    const lines = code.match(/.{1,14}/g);
    const font = Math.min(lines.length === 1 ? 34 : 20, width / Math.max(...lines.map(line => textWidth(line, 1) * 1.12)));
    return text('riftn.com/r/', x, y, 19, center + ' ' + small)
      + lines.map((line, i) => text(line, x, y + (lines.length === 1 ? 43 : 24 + 21 * i), font, center)).join('');
  };
  const perforation = y => `<path d="M0 ${y}h284" stroke="#888" stroke-width="2" stroke-dasharray="4 6"/>
    <circle cy="${y}" r="11"/><circle cx="284" cy="${y}" r="11"/>`;
  const waves = y => `<g transform="translate(0 ${y})">${repeat(26, i => rule(`M-8 ${i * 4}C85 ${148 - i * 3} 185 ${-64 + i * 7} 295 ${i * 4 + 8}`, metal))}</g>`;
  switch (style.id) {
    case 'black-tie':
      return `<rect x="11" y="11" width="262" height="608" fill="none" stroke="${metal}" stroke-width="2"/>
        ${rule('M24 24H260M24 606H260M30 487H120M164 487H254', metal)}
        ${star(142, 65, 1.15)}${star(106, 65, .34)}${star(178, 65, .34)}
        ${text('RIFTN', 142, 115, 15, center + ' letter-spacing="6"')}${title(157)}
        ${frame(295, metal)}${qr(295)}${join(457)}${star(142, 487, .52)}${serial(524)}`;
    case 'cut':
      return `<path d="M0 0H284V130L0 184ZM0 515L284 461V630H0Z"/>
        ${repeat(5, i => rule(`M0 ${193+i*4}l284 -54`))}
        <g fill="#fff">${text('GUEST', 16, 75, 58)}${text('PASS', 16, 135, 58)}
        ${rule('M212 106l48 -48m-36 0h36v36', paper, 5)}${serial(550)}</g>
        ${qr(318)}${join(465)}`;
    case 'portal':
      return `${repeat(4, i => `<rect x="${5+i*5}" y="${5+i*5}" width="${274-i*10}" height="${620-i*10}" rx="${137-i*5}" fill="none" stroke="${metal}" opacity="${.22+i*.2}"/>`)}
        <circle cx="142" cy="85" r="36" fill="${metal}"/>${rule('M124 85h36m-15 -15 15 15 -15 15', ink, 4)}
        ${title(168, 24)}${qr(303)}${join(458)}${serial(497, 142, 174)}`;
    case 'engraved':
      return `<g transform="translate(142 88) scale(1 .74)" fill="none" stroke="#333" stroke-width=".8">
        ${repeat(42, i => `<ellipse rx="126" ry="46" transform="rotate(${i * 180/42})"/>`)}</g>
        <rect y="62" width="284" height="52" fill="#fff"/>${title(99, 31)}
        ${rule('M16 190H268M16 194H268M16 474H268M16 478H268')}
        ${qr(312)}${join(457)}${serial(515)}
        ${repeat(3, i => rule(`M0 ${610+i*5}q35 -15 71 0t71 0t71 0t71 0`))}`;
    case 'frequency':
      return `${waves(-14)}${title(151, 31)}${qr(293)}${join(447)}${serial(478)}${waves(560)}`;
    case 'spine':
      return `<rect width="48" height="630"/><g transform="translate(32 600) rotate(-90)" fill="#fff">
        ${text('RIFTN   /   GUEST PASS', 0, 0, 21, 'letter-spacing="6"')}</g>
        ${rule('M24 27v69m-9 -60 9 -9 9 9', paper, 2)}
        ${text('Scan', 62, 79, 63)}${text('to join', 62, 143, 63)}
        ${rule('M60 172H272M60 177H272M60 454H272')}${qr(315, 166, 222)}${serial(509, 166, 196)}
        ${repeat(27, i => rule(`M${62+i*8} 617v-20`, ink, i % 3 ? 2 : 5))}`;
    case 'finder':
      return `${rule('M14 54V14H54M230 14H270V54M14 576V616H54M230 616H270V576', paper, 2)}
        ${title(81)}${rule('M19 141H111M173 141H265M142 116V166M117 141H167', '#aaa')}
        <circle cx="142" cy="141" r="15" stroke="#fff" fill="none"/>
        ${frame(317, paper)}${qr(317)}${join(485)}${serial(531)}`;
    case 'box-office':
      return `<path d="M0 0H284V160H0Z"/>
        <g fill="#fff">${title(93, 30)}${repeat(11, i => `<rect x="${8+25*i}" y="14" width="17" height="10" rx="2"/><rect x="${8+25*i}" y="136" width="17" height="10" rx="2"/>`)}</g>
        ${qr(292)}${join(448, 32)}${perforation(478)}${serial(527)}`;
    case 'echo':
      return `${repeat(12, i => `<rect x="${5+i*5}" y="${6+i*7}" width="${274-i*10}" height="${618-i*14}" rx="${110-i*5}" stroke="${metal}" fill="none"/>`)}
        <rect x="16" y="102" width="252" height="426" fill="#070707"/>
        ${title(143)}${qr(276)}${join(424)}${serial(458, 142, 184)}`;
    default:
      return `${repeat(47, i => rule(`M${4+i*6} 0v${i%4 === 0 ? 23 : i%2 ? 9 : 15}`))}
        ${text('RIFTN  /  ACCESS', 18, 60, 16, 'letter-spacing="2"')}
        ${rule('M227 71l35 -35m-28 0h28v28', ink, 3)}
        ${text('GUEST', 16, 126, 62)}${text('PASS', 16, 184, 62)}
        ${frame(326, ink)}${qr(326)}${text('Scan to join', 19, 491, 28)}
        ${rule('M246 494v-28m-11 11 11 -11 11 11', ink, 3)}${perforation(511)}${serial(550)}`;
  }
}

function stub(code, style, wide, story) {
  const y = story ? 1280 : 814;
  const h = story ? 640 : 266;
  const fg = style.dark ? paper : ink;
  const link = 'riftn.com/r/' + code;
  const size = Math.min(story ? 45 : 50, 615 / (textWidth(link, 1) * 1.12));
  const motif = `<path d="${style.motif}" stroke="${fg}" stroke-width=".6" fill="none"/>`;
  const horizontal = () => `
    <g transform="translate(46 22) scale(2.5)">${motif}</g>
    ${text('GUEST PASS', 274, 74, 32, 'letter-spacing="4"')}
    ${rule('M48 114H676', fg, 2)}
    ${story ? text('Scan to join', 42, 225, 83) : ''}
    ${text(link, 46, story ? 309 : 202, size, small)}
    ${scan(code, style, story ? 874 : 921, story ? 198 : 133, story ? 350 : 234)}
    ${story ? `<g transform="translate(0 408) scale(4.5)" opacity=".6">${motif}<g transform="translate(80 0)">${motif}</g><g transform="translate(160 0)">${motif}</g></g>` : ''}`;
  return `<svg x="${wide ? 916 : 0}" y="${wide ? 0 : y}" width="${wide ? 284 : 1080}" height="${wide ? 630 : h}" overflow="hidden">
    <rect width="100%" height="100%" fill="${stock(style)}"/>
    <g fill="${fg}">${wide ? widePass(code, style) : horizontal()}</g>
  </svg>
  <path d="${wide ? 'M916 0V630' : 'M0 ' + y + 'h1080'}" stroke="#888" stroke-dasharray="9 9" stroke-width="2"/>
  <g fill="#060606">${(wide ? [[916,0],[916,630]] : [[0,y],[1080,y]]).map(([x,cy]) => `<circle cx="${x}" cy="${cy}" r="15"/>`).join('')}</g>`;
}

export function renderInviteSvg(profile, layout, { logo, avatar, banner, badges = [], design = DEFAULT_PASS, background = 'cover', artwork = '' }) {
  const id = passStyle(design);
  const style = { ...PASS_STYLES.find(item => item.id === id), background: backgroundId(background) };
  const story = layout === 'story';
  const welcome = layout === 'welcome';
  const wide = layout === 'wide';
  const width = wide || welcome ? 1200 : 1080;
  const height = story ? 1920 : wide ? 630 : welcome ? 480 : 1080;
  const artWidth = wide ? 916 : width;
  const artHeight = story ? 1280 : wide || welcome ? height : 814;
  const [lx, ly, lw] = story ? [74, 212, 255] : wide || welcome ? [40, 52, 188] : [64, 64, 239];
  const [px, py, size] = story ? [76, 1102, 104] : wide ? [41, 505, 73] : welcome ? [45, 320, 110] : [66, 640, 105];
  const headline = wide ? `<g letter-spacing="-6">${text('You’re', 34, 271, 148)}${text('invited.', 34, 423, 148)}</g>` : welcome ? '' :
    `<g letter-spacing="-8">${text('You’re', 56, story ? 862 : 360, story ? 179 : 152)}
      ${text('invited.', 56, story ? 1032 : 510, story ? 179 : 152)}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <defs>
      ${foil}
      <linearGradient id="side"><stop stop-color="#000" stop-opacity=".75"/><stop offset=".77" stop-color="#000" stop-opacity="0"/></linearGradient>
      <linearGradient id="base" x2="0" y2="1"><stop offset=".52" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".87"/></linearGradient>
      <radialGradient id="blank" cx=".8" cy=".23" r=".85"><stop stop-color="#484848"/><stop offset="1" stop-color="${ink}"/></radialGradient>
    </defs>
    <rect width="100%" height="100%" fill="url(#blank)"/>
    ${style.background !== 'cover' ? renderBackground(style.background, artWidth, artHeight, artwork)
      : banner ? image(banner, 0, 0, artWidth, artHeight) : ''}
    <rect width="${artWidth}" height="${artHeight}" fill="url(#side)"/>
    <rect width="${artWidth}" height="${artHeight}" fill="url(#base)"/>
    ${image(logo, lx, ly, lw, lw * 213 / 720, 'meet')}
    <g font-family="Manrope" font-weight="700" fill="${paper}">
      ${headline}
      ${signature(profile, avatar, badges, px, py, size, artWidth - 44)}
      ${welcome ? '' : stub(profile.code, style, wide, story)}
    </g>
  </svg>`;
}
