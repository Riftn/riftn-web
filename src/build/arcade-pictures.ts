import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Every sign and both pictures of the entrance, each with a mark of its contents (`fresh` in arcade-view.ts puts it in the address). */
export function arcadePictures(folder: string): Record<string, string> {
  const files = [...readdirSync(join(folder, 'signs')).filter((name) => name.endsWith('.svg')).map((name) => `signs/${name}`), 'street-wide.webp', 'street-tall.webp'];
  return Object.fromEntries(files.map((name) => [`/arcade/${name}`, createHash('sha256').update(readFileSync(join(folder, name))).digest('hex').slice(0, 8)]));
}
