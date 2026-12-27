import { isFlatPicture } from '@/lib/flat-picture';
import { LruCache } from '@/lib/lru-cache';
/**
 * useBlankPoster
 * ==============
 * Detects whether a video poster/thumbnail is a "blank" auto-extracted frame —
 * i.e. near-uniform in colour (a flat black / white / grey capture).
 *
 * Video thumbnails are grabbed from a frame of the clip. When the clip opens on
 * black, the captured frame is a valid-but-empty JPEG that renders as a solid
 * black box (see token 4909). We decode the poster onto a tiny canvas and flag
 * it when the luminance spread across the frame is near zero.
 *
 * - Returns `false` until a poster is proven blank, so real thumbnails never
 *   flash a fallback.
 * - Returns `false` on any load/CORS error (tainted canvas) so we never
 *   misclassify — the poster just behaves as it does today.
 * - Classification is cached per URL so each thumbnail is decoded once across
 *   every card and across navigations.
 */
import { useEffect, useState } from 'react';

const cache = new LruCache<string, boolean>(500);

/**
 * Device-pixel width callers should request the poster at for this check.
 *
 * The classification draws onto a tiny canvas, so anything past that is
 * decoded and thrown away. It matters more than it looks: this hook fetches
 * with crossOrigin="anonymous", which is a separate HTTP cache entry from the
 * <img>/<video poster> no-CORS request, so whatever size it asks for is
 * downloaded IN ADDITION to the poster itself.
 */
export const BLANK_PROBE_WIDTH = 64;

export function useBlankPoster(url?: string | null): boolean {
  const [measured, setMeasured] = useState<{ url: string; blank: boolean } | null>(null);
  const blank = url ? (measured?.url === url ? measured.blank : cache.get(url) ?? false) : false;

  useEffect(() => {
    if (!url) {
      return;
    }
    // Only a blank one is worth drawing the card again for: it was drawn as
    // having a picture.
    const cached = cache.get(url);
    if (cached !== undefined) {
      if (cached) setMeasured({ url, blank: true });
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';

    img.onload = () => {
      if (cancelled) return;
      try {
        const isBlank = isFlatPicture(img);
        cache.set(url, isBlank);
        if (isBlank) setMeasured({ url, blank: true });
      } catch {
        // Tainted canvas (missing CORS) or other read failure — do not flag.
        cache.set(url, false);
      }
    };
    img.src = url;

    return () => {
      cancelled = true;
    };
  }, [url]);

  return blank;
}
