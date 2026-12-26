/**
 * More than one video in a post (Requests 2c202fb9): a video carousel.
 *
 * The first video is the post's own and keeps everything it had (draft upload,
 * trim, edits, cover). Up to three more ride along: each goes up first as a
 * hidden slide post (`videoSlide`), and the post then names them in
 * `videoSet`, in the order they show. The server gives every slide the post's
 * audience and gates.
 */
export const MAX_VIDEO_SET_EXTRAS = 3;

export interface ExtraVideo {
  file: File;
  preview: string;
  /** A frame from about a second in, used as the slide's cover. */
  thumbnail?: string;
  thumbnailBlob?: Blob;
  duration?: number;
}

/** The ids the server returned, read defensively: a slide that did not post is skipped. */
export function videoSetIds(tokenIds: Array<string | number | null | undefined>): number[] {
  const ids: number[] = [];
  for (const raw of tokenIds) {
    const id = Number(raw);
    if (Number.isSafeInteger(id) && id > 0 && !ids.includes(id)) ids.push(id);
  }
  return ids.slice(0, MAX_VIDEO_SET_EXTRAS);
}

/** Move one extra video left (-1) or right (+1). Out of range leaves the list as it is. */
export function moveExtra<T>(list: T[], index: number, step: -1 | 1): T[] {
  const to = index + step;
  if (index < 0 || index >= list.length || to < 0 || to >= list.length) return list;
  const next = list.slice();
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

/** A post's other videos, as the server sends them: tokenIds, in swipe order. */
export function postVideoSet(post: unknown): number[] | undefined {
  const set = (post as { videoSet?: unknown } | null | undefined)?.videoSet;
  if (!Array.isArray(set)) return undefined;
  const ids = videoSetIds(set);
  return ids.length ? ids : undefined;
}

/** Duration and a cover frame for a picked clip. Never throws: a clip that cannot be read just has none. */
export async function readClip(preview: string): Promise<{ duration?: number; thumbnail?: string; thumbnailBlob?: Blob }> {
  const video = document.createElement('video');
  video.preload = 'auto';
  video.muted = true;
  video.playsInline = true;
  video.src = preview;
  try {
    const duration = await new Promise<number>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('timeout')), 15000);
      video.onloadedmetadata = () => { clearTimeout(timeout); resolve(video.duration); };
      video.onerror = () => { clearTimeout(timeout); reject(new Error('unreadable')); };
      video.load();
    });
    await new Promise<void>((resolve) => {
      const timeout = setTimeout(resolve, 5000);
      video.onseeked = () => { clearTimeout(timeout); resolve(); };
      video.currentTime = Math.min(1, duration * 0.1);
    });
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 360;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { duration };
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (!blob || !blob.size) return { duration };
    return { duration, thumbnailBlob: blob, thumbnail: URL.createObjectURL(blob) };
  } catch {
    return {};
  } finally {
    video.removeAttribute('src');
  }
}
