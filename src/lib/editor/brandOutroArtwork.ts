import type { BrandOutroArtwork, BrandOutroLogo } from "./brandOutro";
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

export async function loadBrandOutroArtwork(avatarUrl?: string, signal?: AbortSignal): Promise<BrandOutroArtwork> {
  if (!artworkPromise) {
    const sources = BRAND_OUTRO_SOURCES;
    const font = typeof FontFace === "function" && document.fonts
      ? new FontFace("DeHubOutro", "url(" + sources.font + ")", { weight: "500" }).load().then(face => { document.fonts.add(face); })
      : Promise.resolve();
    artworkPromise = font.then(() => prepareOutroLogo(sources.mark))
      .catch(error => { artworkPromise = undefined; throw error; });
  }
  // Share only the outlines and font. An avatar belongs to exactly one download.
  const [logo, avatar] = await Promise.all([artworkPromise, loadOutroAvatar(avatarUrl, signal)]);
  return { logo, avatar };
}
