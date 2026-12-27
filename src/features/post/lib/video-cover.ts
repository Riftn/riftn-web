import { isFlatPicture } from '@/lib/flat-picture';

/**
 * Where to look for a clip's cover, in order. Plenty of clips open on black for
 * a second or more, and that black frame became the post's picture everywhere.
 */
export function coverTimes(duration: number): number[] {
  const length = Number.isFinite(duration) && duration > 0 ? duration : 0;
  return [...new Set([Math.min(1, length * 0.1), Math.min(3, length * 0.3), length / 2])];
}

function seek(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve) => {
    // Phone browsers sometimes never report the seek: draw what is there.
    const timeout = setTimeout(resolve, 4000);
    video.onseeked = () => { clearTimeout(timeout); resolve(); };
    video.currentTime = time;
  });
}

/** A cover from a loaded clip, past a black opening when there is one. Null when no frame can be read. */
export async function coverFromVideo(video: HTMLVideoElement, firstOnly = false): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const times = coverTimes(video.duration);
  for (const [i, time] of (firstOnly ? [0] : [...times, times[0]]).entries()) {
    if (time !== video.currentTime || video.readyState < 2) await seek(video, time);
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 360;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    // Black all the way through: the first look is as good as any.
    if (i < times.length && isFlatPicture(canvas)) {
      if (firstOnly) return null;
      continue;
    }
    break;
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  return blob?.size ? blob : null;
}
