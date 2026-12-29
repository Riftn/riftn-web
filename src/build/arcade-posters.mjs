// Both clients request these same two URLs. Encode the original once per
// hosted build, before the site snapshot, and keep it out of the download.
import { unlink } from 'node:fs/promises';
import sharp from 'sharp';

const source = 'dist/arcade/smashed-action.png';
const image = sharp(source, { limitInputPixels: 2_000_000 });
const info = await image.metadata();
if (info.format !== 'png' || info.width !== 1672 || info.height !== 941 || (info.pages ?? 1) !== 1) {
  throw Error('Check the Smashed poster source');
}
for (const [file, width, quality, maxBytes] of [
  ['smashed.webp', 1440, 87, 640_000],
  ['smashed.w640.webp', 640, 83, 150_000],
]) {
  const result = await image.clone().resize(width, width * 9 / 16).webp({ quality }).toFile('dist/arcade/' + file);
  if (result.format !== 'webp' || result.width !== width || result.height !== width * 9 / 16 || result.size > maxBytes) {
    throw Error('Check poster dimensions and size for ' + file);
  }
  console.log(file, result.width, result.height, result.size);
}
await unlink(source);
