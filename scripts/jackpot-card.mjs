import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Resvg } from '@resvg/resvg-wasm';
import qrcode from 'qrcode-generator';
import sharp from 'sharp';

// Keep the Raffle gift, frame, type label and wordmark pixel-aligned.
// Fill the copy area with the empty textured strip above it, reflected
// at each edge. Feather the join before laying out the Jackpot copy.
export async function renderJackpotCard(root) {
  const source = resolve(root, 'public/og/raffle.jpg');
  const { data, info } = await sharp(source).greyscale().raw().toBuffer({ resolveWithObject: true });
  if (info.width !== 1200 || info.height !== 630) throw new Error('Unexpected Raffle template size');
  for (let y = 145; y < 475; y++) {
    const sample = 35 + Math.abs((y - 145) % 220 - 110);
    for (let x = 20; x < 605; x++) {
      const mix = Math.min(1, (x - 20) / 18, (605 - x) / 50, (y - 145) / 15, (475 - y) / 24);
      const i = y * 1200 + x;
      data[i] = Math.round(data[i] * (1 - mix) + data[sample * 1200 + x] * mix);
    }
  }

  const qr = qrcode(0, 'M');
  qr.addData('https://riftn.com/christmasjackpot');
  qr.make();
  const n = qr.getModuleCount();
  const modules = [];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (qr.isDark(y, x)) modules.push(`M${2 * x} ${2 * y}h2v2h-2Z`);
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
    <defs>
      <linearGradient id="silver">
        <stop stop-color="#606064"/><stop offset=".48" stop-color="#fafafa"/>
        <stop offset="1" stop-color="#98989e"/>
      </linearGradient>
    </defs>
    <g font-family="Manrope" font-weight="700" fill="url(#silver)" letter-spacing="-4">
      <text x="50" y="273" font-size="99">CHRISTMAS</text>
      <text x="50" y="398" font-size="126">JACKPOT</text>
    </g>
    <text x="58" y="440" font-family="Manrope" font-size="18" fill="#ccc">//  ONE_WINNER</text>
    <text x="262" y="438" font-family="Consolas" font-size="12" fill="#bbb">1,000_tokens  ×  25_dec</text>
    <g transform="translate(${1115 - n} ${547 - n})">
      <rect x="-8" y="-8" width="${2*n+16}" height="${2*n+16}" fill="#f3f3f3"/>
      <path d="${modules.join('')}" fill="#080808"/>
    </g>
  </svg>`;
  const fontBuffers = ['manrope-500', 'manrope-700', 'mono'].map(name =>
    readFileSync(resolve(root, 'public/brand-kit/font', name + '.ttf')));
  const renderer = new Resvg(svg, { font: { fontBuffers, defaultFontFamily: 'Manrope' } });
  const overlay = renderer.render();
  try {
    return await sharp(data, { raw: { width: 1200, height: 630, channels: 1 } })
      .composite([{ input: overlay.asPng() }])
      .jpeg({ quality: 94, chromaSubsampling: '4:4:4' })
      .toBuffer();
  } finally {
    overlay.free();
    renderer.free();
  }
}
