import { paintEditedFrame, type PostVideoEdits } from './video-edits';

interface FrameOptions {
  /** Longest side of the picture, in pixels. The video's own size when left out. */
  maxSide?: number;
  /** JPEG quality, 0 to 1. */
  quality?: number;
}

function toBlob(c: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => c.toBlob((b) => resolve(b?.size ? b : null), 'image/jpeg', quality));
}

/**
 * Frames at each of `times` (seconds) from one video, with its edits painted
 * on, as JPEG blobs in the same order. A frame that cannot be read is null.
 * One hidden <video> seeks through them all, so three frames cost one load.
 */
export function grabVideoFrameBlobs(
  url: string,
  times: number[],
  edits?: PostVideoEdits | null,
  opts: FrameOptions = {},
): Promise<Array<Blob | null>> {
  return new Promise((resolve) => {
    const out: Array<Blob | null> = times.map(() => null);
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.src = url;
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      v.removeAttribute('src');
      v.load();
      resolve(out);
    };
    const timeout = setTimeout(done, 12000 + times.length * 3000);
    v.addEventListener('error', done, { once: true });

    const capture = async (i: number) => {
      if (settled) return;
      if (!v.videoWidth) return done();
      try {
        const scale = opts.maxSide ? Math.min(1, opts.maxSide / Math.max(v.videoWidth, v.videoHeight)) : 1;
        const c = paintEditedFrame(v, Math.round(v.videoWidth * scale), Math.round(v.videoHeight * scale), edits);
        out[i] = await toBlob(c, opts.quality ?? 0.9);
      } catch { /* leave this one empty */ }
      next(i + 1);
    };

    const next = (i: number) => {
      if (settled) return;
      if (i >= times.length) return done();
      const target = Math.min(Math.max(0, times[i]), Math.max(0, (v.duration || times[i]) - 0.001));
      // Some mobile browsers skip seeked when already at the first frame.
      if (target === 0 && v.currentTime === 0) {
        if (v.readyState >= 2) void capture(i);
        else v.addEventListener('loadeddata', () => void capture(i), { once: true });
      } else {
        v.addEventListener('seeked', () => void capture(i), { once: true });
        v.currentTime = target;
      }
    };

    v.addEventListener('loadedmetadata', () => next(0), { once: true });
  });
}

/** The frame at `at` seconds, with the video's edits painted on, as a JPEG blob URL for the post's cover. */
export async function grabVideoFrame(url: string, at: number, edits?: PostVideoEdits | null): Promise<string | null> {
  const [blob] = await grabVideoFrameBlobs(url, [at], edits);
  return blob ? URL.createObjectURL(blob) : null;
}

/** Small JPEG data URLs of a few frames, for a quick look by the suggestion helper. */
export async function grabVideoFrameDataUrls(url: string, times: number[], edits?: PostVideoEdits | null): Promise<string[]> {
  const blobs = await grabVideoFrameBlobs(url, times, edits, { maxSide: 512, quality: 0.6 });
  const read = (b: Blob) => new Promise<string | null>((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(typeof r.result === 'string' ? r.result : null);
    r.onerror = () => resolve(null);
    r.readAsDataURL(b);
  });
  const urls = await Promise.all(blobs.map((b) => (b ? read(b) : Promise.resolve(null))));
  return urls.filter((u): u is string => !!u);
}

/** Like grabVideoFrameDataUrls, with the time (seconds) of each frame that came back. */
export async function grabTimedFrameDataUrls(url: string, times: number[], edits?: PostVideoEdits | null): Promise<{ frames: string[]; frameTimes: number[] }> {
  const blobs = await grabVideoFrameBlobs(url, times, edits, { maxSide: 512, quality: 0.6 });
  const read = (b: Blob) => new Promise<string | null>((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(typeof r.result === 'string' ? r.result : null);
    r.onerror = () => resolve(null);
    r.readAsDataURL(b);
  });
  const urls = await Promise.all(blobs.map((b) => (b ? read(b) : Promise.resolve(null))));
  const frames: string[] = [];
  const frameTimes: number[] = [];
  urls.forEach((u, i) => { if (u) { frames.push(u); frameTimes.push(times[i]); } });
  return { frames, frameTimes };
}

/**
 * Frames for "Suggest title & tags": spread over the whole kept part so the
 * suggestions follow what happens in the video, not one moment. The quarter,
 * half and three-quarter points come first (a helper that only reads three
 * still sees the middle); frameTimes sorts them back into time order.
 */
export function suggestFrameTimes(duration: number, trimStart?: number, trimEnd?: number): number[] {
  const start = Math.max(0, trimStart ?? 0);
  const end = Math.min(duration, trimEnd ?? duration);
  const span = Math.max(0, end - start);
  return [0.25, 0.5, 0.75, 0.05, 0.15, 0.375, 0.625, 0.9].map((p) => Math.max(0.05, start + span * p));
}

/** Where the suggested covers sit: a quarter, half and three quarters into the kept part. */
export function coverSuggestionTimes(duration: number, trimStart?: number, trimEnd?: number): number[] {
  const start = Math.max(0, trimStart ?? 0);
  const end = Math.min(duration, trimEnd ?? duration);
  const span = Math.max(0, end - start);
  return [0.25, 0.5, 0.75].map((p) => Math.max(0.05, start + span * p));
}
