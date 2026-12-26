import { Resvg } from '@resvg/resvg-wasm';

/** Measures words with the fonts the card is drawn with: the right edge of the last letter, from x = 0. */
export function textRuler(fontBuffers) {
  const known = new Map();
  return (text, attrs = '') => {
    const key = `${attrs}|${text}`;
    if (known.has(key)) return known.get(key);
    const escaped = String(text).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
    const family = attrs.includes('font-family') ? '' : ' font-family="Manrope"';
    const renderer = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="400"><text x="0" y="200"${family} ${attrs}>${escaped}</text></svg>`, { font: { fontBuffers, defaultFontFamily: 'Manrope' } });
    let box;
    try {
      box = renderer.getBBox();
      const width = box ? box.x + box.width : 0;
      known.set(key, width);
      return width;
    } finally { box?.free?.(); renderer.free(); }
  };
}

/** Half and quarter size copies of a square picture. */
export function smallerCopies(uri, canvas, toUri) {
  const copies = [];
  let from = uri;
  for (let size = canvas / 2; size >= 32; size /= 2) {
    const renderer = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${size}" height="${size}"><image width="${size}" height="${size}" xlink:href="${from}"/></svg>`);
    let rendered;
    try { rendered = renderer.render(); from = toUri(rendered.asPng(), 'image/png'); }
    finally { rendered?.free(); renderer.free(); }
    copies.push({ size, uri: from });
  }
  return copies;
}
