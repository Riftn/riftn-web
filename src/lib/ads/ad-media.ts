import { shrinkEventCover } from '@/components/app/events/event-cover';
import { grabVideoFrameBlobs } from '@/features/post/lib/video-frames';
import { translateCopy } from '@/i18n/copy';
import type { CreativeKind } from '@/lib/ads/povr';

export const AD_MEDIA_MAX_BYTES = 100 * 1024 * 1024;
const PICTURES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const VIDEOS = ['video/mp4', 'video/webm', 'video/quicktime'];

export interface MediaSize { width: number; height: number; duration: number | null; poster: File | null }

/** A picture's or video's size, plus a still for a video to show before it plays. */
export async function measureAdMedia(file: File): Promise<MediaSize> {
  if (!file.type.startsWith('video/')) {
    const bitmap = await createImageBitmap(file);
    const { width, height } = bitmap;
    bitmap.close();
    return { width, height, duration: null, poster: null };
  }
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  const unreadable = () => new Error(translateCopy('ads.videoUnreadable', { defaultValue: 'Use an MP4, WebM or MOV video.' }));
  try {
    const size = await new Promise<Omit<MediaSize, 'poster'>>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(unreadable()), 15_000);
      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        const { videoWidth: width, videoHeight: height, duration } = video;
        if (width && height && Number.isFinite(duration) && duration > 0) resolve({ width, height, duration });
        else reject(unreadable());
      };
      video.onerror = () => { window.clearTimeout(timer); reject(unreadable()); };
      video.preload = 'metadata';
      video.src = url;
    });
    // The very first frame is often black.
    const [still] = await grabVideoFrameBlobs(url, [Math.min(1, size.duration! / 2)], null, { maxSide: 1280 });
    return { ...size, poster: still && new File([still], 'poster.jpg', { type: 'image/jpeg' }) };
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}

const canOpen = async (file: File) => {
  try {
    (await createImageBitmap(file)).close();
    return true;
  } catch {
    return false;
  }
};

/**
 * A picked file made ready for an ad. Any photo this browser can open is sent
 * as JPG, PNG, WebP or GIF; one it can't open is refused with the reason,
 * because it would show as a blank ad.
 */
export async function prepareAdMedia(file: File): Promise<File> {
  let ready = file;
  if (!file.type.startsWith('video/')) {
    const opens = await canOpen(file);
    if (opens) ready = await shrinkEventCover(file);
    if (!opens || !PICTURES.includes(ready.type)) {
      throw new Error(translateCopy('ads.pictureUnreadable', { defaultValue: "This picture can't be opened. Save it as JPG or PNG and try again." }));
    }
  } else if (!VIDEOS.includes(file.type)) {
    throw new Error(translateCopy('ads.videoUnreadable', { defaultValue: 'Use an MP4, WebM or MOV video.' }));
  }
  if (ready.size > AD_MEDIA_MAX_BYTES) {
    throw new Error(translateCopy('ads.fileTooBig', { defaultValue: 'This file is over 100 MB. Pick a smaller one.' }));
  }
  return ready;
}

/** A picture can't stay on a video ad, or a video on a picture ad. Words-only ads keep it for later. */
export const mediaFits = (url: string | null, kind: CreativeKind) =>
  !url || kind === 'text' || /\.(mp4|webm|mov)$/i.test(url) === (kind === 'video');

/** The web address an ad opens: null when empty, false when it isn't one. */
export function adLink(value: string): string | null | false {
  const text = value.trim();
  if (!text) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`);
    return /^https?:$/.test(url.protocol) && /[^.]\.[^.]+$/.test(url.hostname) ? url.href : false;
  } catch {
    return false;
  }
}
