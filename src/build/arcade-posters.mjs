import { unlink, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';

// Both the build and the asset checks use the same encoder and URL map.
export async function racePosters(source) {
  const image = sharp(source, { limitInputPixels: 2_000_000 });
  const info = await image.metadata();
  if (info.format !== 'png' || info.width !== 1672 || info.height !== 941 || (info.pages ?? 1) !== 1) {
    throw Error('Check the Smashed poster source');
  }
  const covers = new Map();
  for (const [file, width, quality, maxBytes] of [
    ['smashed-race.webp', 1440, 87, 640_000],
    ['smashed-race.w640.webp', 640, 83, 150_000],
  ]) {
    const { data, info: out } = await image.clone().resize(width, width * 9 / 16)
      .webp({ quality }).toBuffer({ resolveWithObject: true });
    if (out.format !== 'webp' || out.width !== width || out.height !== width * 9 / 16 || data.length > maxBytes || data.length < 2000) {
      throw Error('Check poster dimensions and size for ' + file);
    }
    covers.set('/arcade/' + file, data);
    // Keep a copy for older app versions.
    covers.set('/arcade/' + file.replace('smashed-race.', 'smashed.'), data);
  }
  return covers;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const source = 'dist/arcade/smashed-action.png';
  for (const [path, data] of await racePosters(source)) {
    await writeFile('dist' + path, data);
    console.log(path, data.length);
  }
  await unlink(source);
}
