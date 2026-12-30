/** Luminance spread below this (0 to 255) reads as a flat, contentless frame. */
const UNIFORM_THRESHOLD = 12;

/**
 * Whether a picture is one flat colour: a black, white or grey frame, as a clip
 * that fades in opens on. Throws when the canvas may not be read (no CORS).
 */
export function isFlatPicture(picture: CanvasImageSource): boolean {
  const w = 32;
  const h = 18;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return false;
  ctx.drawImage(picture, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  let min = 255;
  let max = 0;
  for (let i = 0; i < data.length; i += 4) {
    // Rec. 601 luma
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (lum < min) min = lum;
    if (lum > max) max = lum;
  }
  return max - min < UNIFORM_THRESHOLD;
}
