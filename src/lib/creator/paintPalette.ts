/**
 * Five colours to paint a wait in, darkest first. A picture that is being
 * edited lends its own, words like "ocean" or "sunset" ask for theirs, and
 * anything else gets the set its own words land on, so the same prompt always
 * waits in the same colours.
 */
export type PaintPalette = readonly [string, string, string, string, string];

const NEON: PaintPalette = ['#12234f', '#c22842', '#f0893a', '#1a8ea6', '#eac596'];
const NORTH: PaintPalette = ['#0d2036', '#1c8f7c', '#4fd0a8', '#2f5f8f', '#cfe6ee'];
const DUSK: PaintPalette = ['#3a1a2e', '#b5452f', '#ee8a3c', '#f3bd5e', '#fbe7c3'];
const MEADOW: PaintPalette = ['#17352a', '#3f7d3a', '#9bbf4a', '#e3c34d', '#f2ecd0'];
const OCEAN: PaintPalette = ['#0b2a45', '#1565a0', '#2fa6b8', '#8fd3cf', '#f1ead6'];
const ROSE: PaintPalette = ['#3a1430', '#a32a5a', '#e5637f', '#f4a79d', '#fbe6d8'];
const DESERT: PaintPalette = ['#3b1f1a', '#8f3f2b', '#cf7345', '#e5b27d', '#f5e6cf'];
const INK: PaintPalette = ['#1b1e24', '#4a5260', '#8a94a3', '#c3cad3', '#f3f4f6'];

const ALL = [NEON, NORTH, DUSK, MEADOW, OCEAN, ROSE, DESERT];

const WORDS: [RegExp, PaintPalette][] = [
  [/\b(black and white|monochrome|noir|pencil|charcoal|sketch|ink|manga|steel|chrome)\b/i, INK],
  [/\b(neon|cyberpunk|city|street|alley|tokyo|osaka|club|nightlife)\b/i, NEON],
  [/\b(snow|ice|icy|frozen|winter|aurora|northern lights|arctic|glacier)\b/i, NORTH],
  [/\b(ocean|sea|beach|underwater|wave|waves|lake|river|rain|pool|sky)\b/i, OCEAN],
  [/\b(sunset|sunrise|dusk|dawn|golden hour|fire|lava|autumn|candle)\b/i, DUSK],
  [/\b(forest|jungle|garden|meadow|grass|field|tree|trees|leaf|leaves|spring|moss)\b/i, MEADOW],
  [/\b(desert|sand|dune|dunes|canyon|mars|clay|western|savanna)\b/i, DESERT],
  [/\b(rose|roses|flower|flowers|blossom|pink|love|wedding|ballet|peony)\b/i, ROSE],
];

export function promptPalette(prompt: string): PaintPalette {
  for (const [words, palette] of WORDS) if (words.test(prompt)) return palette;
  let sum = 7;
  for (let i = 0; i < prompt.length; i++) sum = (sum * 31 + prompt.charCodeAt(i)) >>> 0;
  return ALL[sum % ALL.length];
}

/** Five colours out of a picture's own pixels (RGBA): one per fifth of its light, leaning to its livelier ones. */
export function pixelPalette(pixels: ArrayLike<number>): PaintPalette | null {
  const seen: [number, number, number, number][] = [];
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
    seen.push([r * 0.3 + g * 0.59 + b * 0.11, r, g, b]);
  }
  if (seen.length < 25) return null;
  seen.sort((a, b) => a[0] - b[0]);
  const five = [0, 1, 2, 3, 4].map((n) => {
    const part = seen.slice(Math.floor((n * seen.length) / 5), Math.floor(((n + 1) * seen.length) / 5));
    let [weight, r, g, b] = [0, 0, 0, 0];
    for (const p of part) {
      const w = 8 + Math.max(p[1], p[2], p[3]) - Math.min(p[1], p[2], p[3]);
      weight += w;
      r += p[1] * w;
      g += p[2] * w;
      b += p[3] * w;
    }
    return `#${[r, g, b].map((c) => Math.round(c / weight).toString(16).padStart(2, '0')).join('')}`;
  });
  return five as unknown as PaintPalette;
}
