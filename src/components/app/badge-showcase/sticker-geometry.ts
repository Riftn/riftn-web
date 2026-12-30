export const DEFAULT_FILL = 0.8;
// The source art is 256px; three times that is as sharp as it gets.
export const TEX = 768;
// A thin white edge hugging the art, like a real die-cut.
export const CUT = Math.round(TEX * 0.025);
export const PAD = CUT + 4;

/**
 * Where the artwork (not the cut border) sits on the stage, in CSS pixels
 * relative to the canvas, for a square badge. Lets a DOM copy of the badge
 * land exactly where the sticker will draw it.
 */
export function stickerArtRect(width: number, height: number, fill = DEFAULT_FILL) {
  let size = Math.min(width, height) * fill;
  if (size > width * 0.86) size = width * 0.86;
  const art = size * ((TEX - PAD * 2) / TEX);
  return { x: width / 2 - art / 2, y: height / 2 - art / 2, size: art };
}
