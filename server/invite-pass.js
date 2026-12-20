import qrcode from 'qrcode-generator';
import { profileBadgeRow, textWidth } from './post-share-card.js';

const paper = '#f9f8f3';
const ink = '#100f10';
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
function qrPath(code, cx, cy, space) {
  const qr = qrcode(0, 'M');
  qr.addData('https://riftn.com/r/' + code);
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
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="#242327"/>
    <g clip-path="url(#portrait)">${photo}</g>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2"/>
    ${text(label, left, baseline, font)}
    <g transform="translate(${badgeX} ${baseline - 19 * scale}) scale(${scale})">${row.svg}</g>
    ${username ? text('@' + fit(username, 25), left, cy + size * .35, size * .34, small) : ''}`;
}

function stub(code, wide, story, height) {
  const seam = wide ? 916 : story ? 1280 : 814;
  const shortLink = 'riftn.com/r/' + code;
  const cuts = wide ? [[seam, 0], [seam, height]] : [[0, seam], [1080, seam]];
  const content = wide
    ? `<rect x="931" y="16" width="254" height="598" rx="18" fill="none" stroke="${ink}" stroke-width="2"/>
       <path fill="${ink}" d="M931 101V34Q931 16 949 16H1167Q1185 16 1185 34V101Z"/>
       ${text('GUEST PASS', 1058, 69, 25, center + ' letter-spacing="3" fill="#ffb499"')}
       <rect x="934" y="108" width="248" height="264" fill="#fff"/>
       ${qrPath(code, 1058, 240, 248)}
       ${text('Scan to join', 1058, 410, 31, center)}
       <path d="M932 450H1184" stroke="${ink}" stroke-width="2" stroke-dasharray="4 6"/>
       <circle cx="1058" cy="450" r="19" fill="#ff936a"/>
       <path d="M1058 460V440m-8 8 8-8 8 8" fill="none" stroke="${ink}" stroke-width="3"/>
       ${text('riftn.com/r/', 1058, 505, 23, center + ' ' + small)}
       ${code.match(/.{1,11}/g).map((line, i) => text(line, 1058, code.length > 11 ? 532 + 22 * i : 562,
         Math.min(code.length > 11 ? 19 : 34, 214 / line.length), center)).join('')}`
    : story
      ? `<rect x="42" y="1324" width="996" height="368" rx="24" fill="none" stroke="${ink}" stroke-width="3"/>
         <rect x="72" y="1360" width="300" height="72" rx="12" fill="${ink}"/>
         ${text('GUEST PASS', 222, 1407, 32, center + ' fill="#ffb499" letter-spacing="4"')}
         ${text('Scan to join', 71, 1531, 79)}
         ${text(shortLink, 76, 1617, Math.min(44, 550 / (textWidth(shortLink, 1) * 1.07)), small)}
         ${qrPath(code, 833, 1504, 376)}`
      : `<rect x="24" y="832" width="1032" height="230" rx="20" fill="none" stroke="${ink}" stroke-width="3"/>
         <rect x="62" y="865" width="300" height="72" rx="12" fill="${ink}"/>
         ${text('GUEST PASS', 212, 912, 32, center + ' fill="#ffb499" letter-spacing="4"')}
         ${text(shortLink, 63, 1003, Math.min(60, 692 / (textWidth(shortLink, 1) * 1.07)))}
         ${qrPath(code, 915, 947, 262)}`;
  return `<g fill="${ink}">
    <rect x="${wide ? seam : 0}" y="${wide ? 0 : seam}" width="100%" height="100%" fill="${paper}"/>
    <path d="M${cuts[0].join(' ')}L${cuts[1].join(' ')}" stroke="#adaaa4" stroke-dasharray="11 10" stroke-width="3"/>
    ${cuts.map(([x,y]) => `<circle cx="${x}" cy="${y}" r="20"/>`).join('')}
    ${content}</g>`;
}

export function renderInviteSvg(profile, layout, { logo, avatar, banner, badges = [] }) {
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
      <linearGradient id="side"><stop stop-color="#070506" stop-opacity=".75"/><stop offset=".77" stop-color="#070506" stop-opacity="0"/></linearGradient>
      <linearGradient id="base" x2="0" y2="1"><stop offset=".52" stop-color="#080707" stop-opacity="0"/><stop offset="1" stop-color="#080707" stop-opacity=".87"/></linearGradient>
      <radialGradient id="blank" cx=".8" cy=".23" r=".85"><stop stop-color="#834a3b"/><stop offset="1" stop-color="${ink}"/></radialGradient>
    </defs>
    <rect width="100%" height="100%" fill="url(#blank)"/>
    ${banner ? image(banner, 0, 0, artWidth, artHeight) : ''}
    <rect width="${artWidth}" height="${artHeight}" fill="url(#side)"/>
    <rect width="${artWidth}" height="${artHeight}" fill="url(#base)"/>
    ${image(logo, lx, ly, lw, lw * 213 / 720, 'meet')}
    <g font-family="Manrope" font-weight="700" fill="${paper}">
      ${headline}
      ${signature(profile, avatar, badges, px, py, size, artWidth - 44)}
      ${welcome ? '' : stub(profile.code, wide, story, height)}
    </g>
  </svg>`;
}
