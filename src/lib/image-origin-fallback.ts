import {
  IMAGE_TRANSFORM_ORIGIN,
  cdnImageSource,
  directMediaUrl,
  isImageCopyUrl,
  isImageTransformUrl,
  isMediaCdnDown,
  markImageTransformsDown,
  markMediaCdnDown,
} from './media-url';
import { DEHUB_CDN_BASE } from '@/lib/api/dehub';

/** One failure can be a single missing file; this many means the transform host itself is out of reach. */
const FAILURES_BEFORE_SWITCH = 3;

const PROBE_TIMEOUT_MS = 6000;
/** Styled `visibility: hidden` in index.css. */
export const FAILED_ATTRIBUTE = 'data-image-failed';

let failures = 0;

function loadOriginal(img: HTMLImageElement): void {
  const current = img.currentSrc || img.src;
  if (!isImageTransformUrl(current)) return;
  const original = isMediaCdnDown() ? directMediaUrl(current) : cdnImageSource(current);
  if (!original || original === current) return;
  // srcset wins over src, so it has to go or the browser keeps asking for a transform.
  img.removeAttribute('srcset');
  img.removeAttribute('sizes');
  img.src = original;
}

/** A Spaces CDN URL, or a transform of one. */
function onCdn(url: string): boolean {
  return !!url && cdnImageSource(url).startsWith(DEHUB_CDN_BASE);
}

/** Move one picture, video or audio element from the Spaces CDN to the bucket's direct address. */
function loadDirect(el: Element): void {
  if (el instanceof HTMLImageElement) {
    const current = el.currentSrc || el.src;
    if (!onCdn(current)) return;
    el.removeAttribute('srcset');
    el.removeAttribute('sizes');
    el.src = directMediaUrl(current);
    return;
  }
  if (el instanceof HTMLSourceElement) {
    if (!el.src.startsWith(DEHUB_CDN_BASE)) return;
    el.src = directMediaUrl(el.src);
    const media = el.parentElement;
    if (media instanceof HTMLMediaElement) media.load();
    return;
  }
  if (el instanceof HTMLMediaElement) {
    if (el instanceof HTMLVideoElement && onCdn(el.poster)) el.poster = directMediaUrl(el.poster);
    // hls.js (blob:) sources are left alone; their MP4 fallback lands here.
    if (!el.src.startsWith(DEHUB_CDN_BASE)) return;
    const at = el.currentTime;
    const playing = !el.paused;
    el.src = directMediaUrl(el.src);
    if (at > 0) el.currentTime = at;
    if (playing) void el.play().catch(() => undefined);
  }
}

function moveEverythingDirect(): void {
  document.querySelectorAll('img, video, audio, source').forEach(loadDirect);
}

/** True when the host answers at all (any status); false on a network failure or timeout. */
function reachable(url: string): Promise<boolean> {
  if (typeof fetch !== 'function' || typeof AbortController === 'undefined') return Promise.resolve(true);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  return fetch(url, { cache: 'no-store', mode: 'no-cors', signal: controller.signal })
    .then(() => true, () => false)
    .finally(() => clearTimeout(timer));
}

// Outside images/, avatars/... so the service worker's media cache never answers it.
const CDN_PROBE_URL = `${DEHUB_CDN_BASE}reachability`;
/** How long a passing probe is trusted before the next failure asks again. */
const CDN_PROBE_TRUST_MS = 30_000;
let cdnProbe: Promise<boolean> | null = null;

/** One probe at a time. Out of reach is final for the session: everything moves to the direct address. */
function checkCdn(): Promise<boolean> {
  if (isMediaCdnDown()) return Promise.resolve(false);
  if (!cdnProbe) {
    const probe = reachable(CDN_PROBE_URL).then((ok) => {
      if (ok) {
        setTimeout(() => { if (cdnProbe === probe) cdnProbe = null; }, CDN_PROBE_TRUST_MS);
      } else {
        markMediaCdnDown();
        moveEverythingDirect();
      }
      return ok;
    });
    cdnProbe = probe;
  }
  return cdnProbe;
}

/**
 * Any feed, avatar or card image that fails through the Cloudflare transform
 * is retried from the original on the Spaces CDN. A capturing listener on the
 * document covers every <img> without touching each call site. After a few
 * failures every image still pointed at a transform is switched at once, and
 * cdnImage() stops building transform URLs for the session.
 *
 * The Spaces CDN sits behind Cloudflare too. When it cannot be reached either,
 * every picture, video and audio file on the page (and every one built after,
 * see cdnMediaUrl) moves to the bucket's direct address on DigitalOcean.
 */
export function installImageOriginFallback(): void {
  if (typeof document === 'undefined') return;
  const switchAll = () => {
    markImageTransformsDown();
    document.querySelectorAll<HTMLImageElement>('img').forEach(loadOriginal);
  };
  // A failed image is hidden until something loads into it, so the browser's
  // broken-image icon never paints, whether or not a fallback is coming.
  document.addEventListener('load', (event) => {
    const img = event.target;
    if (img instanceof HTMLImageElement && img.hasAttribute(FAILED_ATTRIBUTE)) img.removeAttribute(FAILED_ATTRIBUTE);
  }, true);
  document.addEventListener('error', (event) => {
    const el = event.target;
    if (el instanceof HTMLMediaElement || el instanceof HTMLSourceElement) {
      if (!el.src.startsWith(DEHUB_CDN_BASE)) return;
      void checkCdn().then((ok) => { if (!ok) loadDirect(el); });
      return;
    }
    if (!(el instanceof HTMLImageElement)) return;
    el.setAttribute(FAILED_ATTRIBUTE, '');
    const current = el.currentSrc || el.src;
    if (isMediaCdnDown()) {
      loadDirect(el);
      return;
    }
    if (isImageCopyUrl(current)) {
      // A ready-made copy not made yet (or gone): its original is there.
      loadOriginal(el);
      return;
    }
    if (current.startsWith(DEHUB_CDN_BASE)) {
      // The original failed too: one missing file, or the CDN host out of reach.
      void checkCdn().then((ok) => { if (!ok) loadDirect(el); });
      return;
    }
    if (!isImageTransformUrl(current)) return;
    loadOriginal(el);
    failures += 1;
    if (failures === FAILURES_BEFORE_SWITCH) switchAll();
  }, true);
  // A blocked connection can take far longer than this to error on its own.
  // The service worker never answers /cdn-cgi/, so this reaches the network.
  void reachable(`${IMAGE_TRANSFORM_ORIGIN}/cdn-cgi/trace`).then((ok) => {
    if (ok) return;
    switchAll();
    void checkCdn();
  });
}
