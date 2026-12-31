import { startPostTest } from '@/lib/api/dehub/post-tests';
import type { CoverTest } from '../types';

const LONG_SIDE = 1920;

/** A picture too heavy to send as a cover, made smaller. */
export async function downscaleImage(file: Blob): Promise<Blob> {
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, LONG_SIDE / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ?? file), 'image/jpeg', 0.9));
}

/** What there is to test, or null when nothing was added to the post's own cover and title. */
export function testOf(test: CoverTest | undefined, title: string): { covers: Blob[]; titles: string[]; hours: number } | null {
  if (!test) return null;
  const covers = test.covers.filter((c): c is Blob => !!c);
  const other = test.title.trim();
  const titles = other && other !== title.trim() ? [other] : [];
  return covers.length || titles.length ? { covers, titles, hours: test.hours } : null;
}

/** Starts the test on the post that was just made. */
export async function sendCoverTest(tokenId: number | string, test: CoverTest | undefined, title: string): Promise<void> {
  const send = testOf(test, title);
  if (send) await startPostTest(tokenId, send);
}
