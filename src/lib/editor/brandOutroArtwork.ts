import type { BrandOutroArtwork, BrandOutroBadge, BrandOutroLogo } from "./brandOutro";
import { BRAND_OUTRO_SOURCES } from "./brandOutroSources";

// Sample the three paths of the official white icon once, in centred logo coordinates.
function prepareOutroLogo(mark: string): BrandOutroLogo {
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  return mark.split("M").slice(1).map(part => {
    path.setAttribute("d", "M" + part);
    const length = path.getTotalLength();
    const count = Math.ceil(length / 4);
    return Array.from({ length: count }, (_, i) => {
      const p = path.getPointAtLength(length * i / count);
      return [(p.x - 956) / 908, (p.y - 828) / 1184] as const;
    });
  });
}

// A failed or cross-origin portrait must never block the video or taint the export canvas.
function loadOutroAvatar(url?: string, signal?: AbortSignal): Promise<HTMLCanvasElement | undefined> {
  if (!url || !/^https:\/\//i.test(url) || signal?.aborted) return Promise.resolve(undefined);
  return new Promise(resolve => {
    const image = new Image();
    const finish = (avatar?: HTMLCanvasElement) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
      image.onload = image.onerror = null;
      resolve(avatar);
    };
    const cancel = () => { finish(); image.removeAttribute("src"); };
    const timer = setTimeout(cancel, 2500);
    signal?.addEventListener("abort", cancel, { once: true });
    image.crossOrigin = "anonymous";
    image.referrerPolicy = "no-referrer";
    image.onerror = () => finish();
    image.onload = () => {
      try {
        const w = image.naturalWidth, h = image.naturalHeight;
        const side = Math.min(w, h);
        if (!side) return finish();
        const avatar = document.createElement("canvas");
        avatar.width = avatar.height = Math.min(512, side);
        const ctx = avatar.getContext("2d");
        if (!ctx) return finish();
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(image, (w - side) / 2, (h - side) / 2, side, side, 0, 0, avatar.width, avatar.height);
        finish(avatar);
      } catch { finish(); }
    };
    image.src = url;
  });
}

let artworkPromise: Promise<BrandOutroLogo> | undefined;

/** Draws a badge still, trims it to its artwork and finds the rows it stands between: a lone claw or whisker does not count. */
function loadOutroBadge(url: string, signal?: AbortSignal): Promise<BrandOutroBadge | undefined> {
  return new Promise(resolve => {
    const image = new Image();
    const finish = (badge?: BrandOutroBadge) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
      image.onload = image.onerror = null;
      resolve(badge);
    };
    const cancel = () => { finish(); image.removeAttribute("src"); };
    const timer = setTimeout(cancel, 2500);
    signal?.addEventListener("abort", cancel, { once: true });
    if (!url.startsWith("data:")) image.crossOrigin = "anonymous";
    image.onerror = () => finish();
    image.onload = () => {
      try {
        const scale = Math.min(1, 256 / Math.max(image.naturalWidth, image.naturalHeight));
        const w = Math.round(image.naturalWidth * scale), h = Math.round(image.naturalHeight * scale);
        const full = document.createElement("canvas");
        full.width = w; full.height = h;
        const ctx = full.getContext("2d");
        if (!ctx) return finish();
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(image, 0, 0, w, h);
        const { data } = ctx.getImageData(0, 0, w, h);
        let left = w, top = h, right = -1, bottom = -1;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          if (data[(y * w + x) * 4 + 3] <= 16) continue;
          if (x < left) left = x;
          if (x > right) right = x;
          if (y < top) top = y;
          if (y > bottom) bottom = y;
        }
        if (right < left) return finish();
        const art = document.createElement("canvas");
        art.width = right - left + 1; art.height = bottom - top + 1;
        let first = top, last = bottom;
        const solid = (y: number) => {
          let on = 0;
          for (let x = left; x <= right; x++) if (data[(y * w + x) * 4 + 3] > 16) on++;
          return on >= art.width / 8;
        };
        while (first < last && !solid(first)) first++;
        while (last > first && !solid(last)) last--;
        const out = art.getContext("2d");
        if (!out) return finish();
        out.drawImage(full, -left, -top);
        finish({ art, ink: [first - top, last + 1 - top] });
      } catch { finish(); }
    };
    image.src = url;
  });
}

export async function loadBrandOutroArtwork(avatarUrl?: string, signal?: AbortSignal, badgeUrl?: Promise<string | null>): Promise<BrandOutroArtwork> {
  if (!artworkPromise) {
    const sources = BRAND_OUTRO_SOURCES;
    const font = typeof FontFace === "function" && document.fonts
      ? new FontFace("DeHubOutro", "url(" + sources.font + ")", { weight: "500" }).load().then(face => { document.fonts.add(face); })
      : Promise.resolve();
    artworkPromise = font.then(() => prepareOutroLogo(sources.mark))
      .catch(error => { artworkPromise = undefined; throw error; });
  }
  // Share only the outlines and font. An avatar and a badge belong to exactly one download.
  const [logo, avatar, badge] = await Promise.all([artworkPromise, loadOutroAvatar(avatarUrl, signal), badgeUrl?.then(url => url ? loadOutroBadge(url, signal) : undefined)]);
  return { logo, avatar, badge };
}
