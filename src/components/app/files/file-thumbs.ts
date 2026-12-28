/**
 * Small previews for photos and videos in the My Files list.
 *
 * Each file gets a short-lived signed link from /files/:id/download?inline=1.
 * Links are cached for 10 minutes (they last 15) and fetched four at a time,
 * so a folder of 200 photos does not fire 200 calls at once.
 */
import { driveApi, type DriveFile } from '@/lib/api/dehub/drive';

const TTL_MS = 10 * 60 * 1000;
const MAX_IMAGE_BYTES = 30 * 1024 * 1024;
const PARALLEL = 4;

const cache = new Map<string, { url: string | null; at: number }>();
const waiting = new Map<string, Promise<string | null>>();
const queue: Array<() => void> = [];
let running = 0;

export function canThumb(file: Pick<DriveFile, 'kind' | 'size' | 'trashedAt'> & { id?: string }): boolean {
  if (!file.id || file.trashedAt) return false;
  if (file.kind === 'image') return !file.size || file.size <= MAX_IMAGE_BYTES;
  return file.kind === 'video';
}

function next() {
  while (running < PARALLEL && queue.length) {
    running += 1;
    queue.shift()!();
  }
}

export function cachedThumb(id: string): string | null | undefined {
  const hit = cache.get(id);
  return hit && Date.now() - hit.at < TTL_MS ? hit.url : undefined;
}

export function thumbUrl(id: string): Promise<string | null> {
  const hit = cachedThumb(id);
  if (hit !== undefined) return Promise.resolve(hit);
  const pending = waiting.get(id);
  if (pending) return pending;
  const p = new Promise<string | null>((resolve) => {
    queue.push(() => {
      driveApi.download(id, true)
        .then((d) => d.url || null)
        .catch(() => null)
        .then((url) => {
          cache.set(id, { url, at: Date.now() });
          waiting.delete(id);
          running -= 1;
          resolve(url);
          next();
        });
    });
    next();
  });
  waiting.set(id, p);
  return p;
}
