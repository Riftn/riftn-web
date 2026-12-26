/**
 * A page opened by its own address, before the app is there: its shape goes on
 * the screen and its first answers are asked for, next to its code. The build
 * puts this in a small file per page and screen size (src/build/page-code.ts),
 * so no other page carries it.
 */
import { getPeriodCutoff } from '@/lib/topic-period';
import { buildFeedImageUrls, buildImageUrl, cdnImage, cdnImageSrcSet, deviceWidth } from '@/lib/media-url';
import { holdPagePosts, IMAGE_TILE_WIDTHS, VIDEO_POSTER_SIZES, VIDEO_POSTER_WIDTHS } from '@/lib/page-posts';
import { entryFor, lookFor, type BonesSize, type PageShapes } from '@/lib/page-bones-look';

export interface PageStart {
  /** The page's name in src/data/page-bones. */
  bones: string;
  size: BonesSize;
  /** Its shapes per look (`phone`, `scene-phone`…), under the names in that folder. */
  shapes: Record<string, PageShapes>;
  /** What the page asks a visitor's first answers from. */
  data: string[];
  /** The same from the database: public reads, `{week}` is a week ago. */
  reads: string[];
  /** The first of `data` is a list of posts, shown as cards or as the wall of photos. */
  posts?: 'cards' | 'wall';
  files: string[];
}

/** The shape on screen, so the app's own placeholder carries on from it (PageBonesLoader, PageBones). */
export type PageStartWindow = Window & { __pageShape?: { page: string; path: string; at: number; shape: HTMLElement } };

function draw({ bones, size, shapes }: PageStart, signedIn: boolean): void {
  const root = document.getElementById('root');
  const boot = root?.querySelector('.bskel');
  // No grey boot page any more means the app has drawn already.
  if (!root || !boot) return;
  const entry = entryFor(shapes[lookFor(size, document.documentElement.dataset.theme)] ?? {}, bones, signedIn);
  if (!entry) return;
  const [, height, pill, raw] = entry;
  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText = 'position:absolute;inset:0 0 auto;height:100dvh;overflow:hidden';
  // The empty top bar is PhonePillSkeleton's (PageSkeletons). It has nothing to stick to yet.
  layer.innerHTML = `<div class="page-bones" style="height:${height}px">${pill
    ? '<div data-feed-nav-outer data-kit-pill-outer data-pill-skeleton class="relative z-50 px-2 pt-1 pb-2 sm:px-3"><div data-feed-nav data-kit-pill class="relative z-10 flex flex-col rounded-xl bg-zinc-900" style="overflow-x:clip;overflow-clip-margin:8px"><span data-nav-glass-backdrop></span><div class="relative z-20 flex min-h-9 items-center"></div></div></div>'
    : ''}${raw.split(';').map((bone) => {
    const [x, y, w, h, r, kind] = bone.split(',');
    return `<i class="${kind}" style="left:${+x / 10}%;top:${y}px;width:${+w / 10}%;height:${h}px;border-radius:${r}px"></i>`;
  }).join('')}</div>`;
  // Immersive's grey page has a tab capsule at the top, which would shine through.
  for (const part of boot.children) (part as HTMLElement).style.visibility = 'hidden';
  root.appendChild(layer);
  (window as PageStartWindow).__pageShape = { page: bones, path: location.pathname, at: performance.now(), shape: layer.firstElementChild as HTMLElement };
}

function ask(data: string[]): void {
  for (const href of data) {
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'fetch';
    link.crossOrigin = 'anonymous';
    link.href = href.replace('{week}', () => encodeURIComponent(getPeriodCutoff('1w')));
    document.head.appendChild(link);
  }
}

/** The first posts are read here too, so their pictures don't wait for the app. The app takes the answer over. */
function askPosts(url: string, look: 'cards' | 'wall'): void {
  const answer = fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout?.(8000) })
    .then((response) => (response.ok ? response.json() : null)).catch(() => null);
  holdPagePosts(url, answer);
  void answer.then((posts) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows: any[] = posts?.result ?? [];
    const wide = window.matchMedia('(min-width: 768px)').matches;
    const load = (src: string | undefined, widths: number[], sizes: string) => {
      if (!src) return;
      const photo = new Image();
      photo.fetchPriority = 'high';
      photo.sizes = sizes;
      photo.srcset = cdnImageSrcSet(src, widths) ?? '';
      photo.src = src;
    };
    if (look === 'cards') {
      const first = rows.find((row) => row.imageUrl);
      if (first) load(cdnImage(buildImageUrl(first.tokenId, first.imageUrl), { width: deviceWidth(wide ? 680 : 360) }), VIDEO_POSTER_WIDTHS, VIDEO_POSTER_SIZES);
    } else if (!wide) {
      // Every fourth photo of the wall is a large one, two of its three columns wide.
      for (const row of [rows[0], rows[4]]) load(row && buildFeedImageUrls(row.imageUrls)?.[0], IMAGE_TILE_WIDTHS, '67vw');
    }
  });
}

export function startPage(page: PageStart): string[] {
  try {
    const signedIn = !!localStorage.getItem('dehub_token');
    // An address with a question in it (a tab, a search) opens on other answers.
    if (!location.search && localStorage.getItem('dhb_kids_mode') !== '1') {
      // A member's answers carry their token, so only a visitor's can be asked for ahead.
      if (!signedIn) {
        ask(page.posts ? page.data.slice(1) : page.data);
        if (page.posts) askPosts(page.data[0], page.posts);
      }
      if (!Object.keys(localStorage).some((key) => /^sb-.+-auth-token$/.test(key))) ask(page.reads);
    }
    if (document.getElementById('root')) draw(page, signedIn);
    else document.addEventListener('DOMContentLoaded', () => draw(page, signedIn), { once: true });
  } catch { /* The app draws the page either way. */ }
  return page.files;
}
