/**
 * A page opened by its own address, before the app is there: its shape goes on
 * the screen and its first answers are asked for, next to its code. The build
 * puts this in a small file per page and screen size (src/build/page-code.ts),
 * so no other page carries it.
 */
import { isCanvasTheme } from '@/lib/canvas-themes';
import { NIGHT, STILL_STYLE, likelyStreet, streetStill } from '@/components/app/arcade/arcade-view';
import { getPeriodCutoff } from '@/lib/topic-period';
import { buildAvatarUrl, buildFeedImageUrls, buildImageUrl, cdnImage, cdnImageSrcSet, deviceWidth } from '@/lib/media-url';
import { holdPagePosts, holdPageRow, ownAnswer, IMAGE_TILE_WIDTHS, VIDEO_POSTER_SIZES, VIDEO_POSTER_WIDTHS } from '@/lib/page-posts';
import type { RowFill } from './page-row';
import { currentSize, entryFor, lookFor, wordStyle, type BonesPicture, type BonesSize, type BonesWords, type PageShapes } from '@/lib/page-bones-look';
import { plainAddress } from '@/lib/plain-address';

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
  /** The one row the page is about, from the database as well. `{id}` is the last part of the address. */
  row?: string;
  /** The first of `data` is a list of posts, shown as cards or as the wall of photos, or drawn here once the row is there. `{id}` as for the row. */
  posts?: 'cards' | 'wall' | 'drawn';
  /** It opens over the whole screen for a member: on black, with more code and an answer only they get. */
  opens?: { look: string; files: string[]; fonts: string[]; mine: string };
  /** The Arcade street, in the dark until it can be walked: for whoever has 3D, with the code and first pictures it needs. */
  night?: { files: string[]; pictures: string[] };
  /** Headings that stand there as words from the start, per look. */
  words?: Record<string, BonesWords>;
  /** Its first picture, per look. */
  picture?: Record<string, BonesPicture>;
  files: string[];
}

/** The shape on screen, so the app's own placeholder carries on from it (PageBonesLoader, PageBones). */
export type PageStartWindow = Window & { __pageShape?: {
  page: string; path: string; at: number; shape: HTMLElement; look: string; words: BonesWords; picture?: BonesPicture;
  /** It says what this very page is about (page-row.ts): grey bars in its place would be a step back. */
  filled?: true;
} };

const readsEnglish = () => /^en\b/i.test(new URLSearchParams(location.search).get('hl') || localStorage.getItem('user-preferred-language') || navigator.language);

/**
 * The words are English, and stand where System and the themes with a picture
 * behind the page have them. Light, Minimal and Scroller share System's shape
 * but not its margins, and War sets its headings in its own type.
 */
function readsWords(theme: string | undefined): boolean {
  return readsEnglish() && (theme === 'system' || (theme !== 'war' && isCanvasTheme(theme)));
}

/** What ArcadeNight draws once the app is there. The phone app has its own screen over it. */
function drawNight(root: HTMLElement): void {
  if ('ReactNativeWebView' in window) return;
  const dark = document.createElement('div');
  dark.dataset.early = '';
  dark.setAttribute('aria-hidden', 'true');
  dark.style.cssText = `position:fixed;inset:0;z-index:100;background:${NIGHT}`;
  const src = streetStill();
  if (src) {
    const still = dark.appendChild(Object.assign(new Image(), { src, alt: '', fetchPriority: 'high' }));
    still.style.cssText = STILL_STYLE;
  }
  if (readsEnglish() && matchMedia('(max-width: 767px)').matches) {
    const title = dark.appendChild(document.createElement('b'));
    title.textContent = 'Arcade';
    title.style.cssText = "position:absolute;left:16px;top:calc(6px + env(safe-area-inset-top));font:600 18px/44px Manrope,'Manrope Fallback',sans-serif;color:#fff";
  }
  root.appendChild(dark);
}

function draw({ bones, size, shapes, opens, words: headings, picture, night }: PageStart, signedIn: boolean): void {
  const root = document.getElementById('root');
  const boot = root?.querySelector('.bskel');
  // No grey boot page any more means the app has drawn already.
  if (!root || !boot) return;
  if (night && likelyStreet()) {
    // Beside a computer's side menu there is nothing yet.
    if (size !== 'desktop') drawNight(root);
    return;
  }
  if (opens && signedIn) {
    const black = document.createElement('div');
    black.dataset.early = '';
    black.setAttribute('aria-hidden', 'true');
    black.style.cssText = 'position:fixed;inset:0;z-index:100;background:#000';
    black.innerHTML = opens.look;
    root.appendChild(black);
    const me = JSON.parse(localStorage.getItem('dehub_user') || '{}');
    const face = me.avatarImageUrl && buildAvatarUrl(me.address, me.avatarImageUrl, deviceWidth(52));
    if (face) black.appendChild(Object.assign(new Image(), { src: face, alt: '' }));
    return;
  }
  // A link to one chat opens on that chat, not on the list.
  if (bones === 'messages' && !plainAddress()) return;
  const { theme } = document.documentElement.dataset;
  const look = lookFor(size === 'desktop' ? currentSize() : size, theme);
  const entry = entryFor(shapes[look] ?? {}, bones, signedIn);
  if (!entry) return;
  const words = (readsWords(theme) && entry === shapes[look]?.[bones] && headings?.[look]) || {};
  const shown = entry === shapes[look]?.[bones] ? picture?.[look] : undefined;
  const [width, height, pill, raw] = entry;
  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText = 'position:absolute;inset:0 0 auto;height:100dvh;overflow:hidden';
  // The empty top bar is PhonePillSkeleton's (PageSkeletons). It has nothing to stick to yet.
  layer.innerHTML = `<div class="page-bones"${bones === 'messages' ? ' data-inbox-skeleton' : ''} style="height:${height}px${width >= 1200 ? `;max-width:${width}px` : ''}">${pill
    ? '<div data-feed-nav-outer data-kit-pill-outer data-pill-skeleton class="relative z-50 px-2 pt-1 pb-2 sm:px-3"><div data-feed-nav data-kit-pill class="relative z-10 flex flex-col rounded-xl bg-zinc-900" style="overflow-x:clip;overflow-clip-margin:8px"><span data-nav-glass-backdrop></span><div class="relative z-20 flex min-h-9 items-center"></div></div></div>'
    : ''}${raw.split(';').map((bone, i) => {
    const word = words[i];
    if (word) return `<b style="${wordStyle(word)}">${word[0]}</b>`;
    if (word === null) return '';
    if (shown?.[1] === i) return `<img src="${shown[0]}" alt="" fetchpriority="high" style="${shown[2]}">`;
    const [x, y, w, h, r, kind] = bone.split(',');
    return `<i class="${kind}" style="left:${+x / 10}%;top:${y}px;width:${+w / 10}%;height:${h}px;border-radius:${r}px"></i>`;
  }).join('')}</div>`;
  // What a browser first draws fully see-through is left out of its page timing for good.
  if (shown || Object.keys(words).length) (layer.firstElementChild as HTMLElement).style.animationName = 'page-in';
  // Immersive's grey page has a tab capsule at the top, which would shine through.
  for (const part of boot.children) (part as HTMLElement).style.visibility = 'hidden';
  root.appendChild(layer);
  (window as PageStartWindow).__pageShape = { page: bones, path: location.pathname, at: performance.now(), shape: layer.firstElementChild as HTMLElement, look, words, picture: shown };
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

/** The app takes the answer over (getYearNumbers), or asks again when it did not come. */
function askMine({ fonts, mine }: NonNullable<PageStart['opens']>): void {
  for (const href of fonts) {
    document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'preload', as: 'font', type: 'font/woff2', crossOrigin: 'anonymous', href }));
  }
  // A token about to run out is renewed by the app first.
  if (!(Number(localStorage.getItem('dehub_token_expires_at')) > Date.now() + 30_000)) return;
  const url = mine.replace('{tz}', () => encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'));
  holdPagePosts(ownAnswer(url), fetch(url, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${localStorage.getItem('dehub_token')}` }, cache: 'no-store', signal: AbortSignal.timeout?.(8000),
  }).then((response) => (response.ok ? response.json() : null)).catch(() => null));
}

const withId = (url: string) => url.replace('{id}', () => location.pathname.split('/').filter(Boolean).pop()!);

function askRow(url: string): Promise<unknown> {
  const answer = fetch(withId(url), { signal: AbortSignal.timeout?.(8000) })
    .then((response) => (response.ok ? response.json() : null)).then((rows) => rows?.[0] ?? null).catch(() => null);
  holdPageRow(answer);
  return answer;
}

/** The row's own words, while the shape still stands. */
function say(row: unknown, fill: RowFill, page: PageStart): void | Promise<void> {
  const early = (window as PageStartWindow).__pageShape;
  if (!row || !early?.shape.isConnected) return;
  early.filled = true;
  // It has faded in by now, or would fade the words in with it.
  early.shape.style.animation = 'none';
  return fill(row as never, early.shape, page);
}

/** The first posts are read here too, so their pictures don't wait for the app. The app takes the answer over. */
function askPosts(asked: string, look: NonNullable<PageStart['posts']>): void {
  const url = withId(asked);
  const answer = fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout?.(8000) })
    .then((response) => (response.ok ? response.json() : null)).catch(() => null);
  holdPagePosts(url, answer);
  if (look === 'drawn') return;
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

export function startPage(page: PageStart, fill?: RowFill): string[] {
  let files = page.files;
  try {
    const signedIn = !!localStorage.getItem('dehub_token');
    let row: Promise<unknown> | undefined;
    // An address with a question in it (a tab, a search) opens on other answers.
    if ((plainAddress() || page.night) && localStorage.getItem('dhb_kids_mode') !== '1') {
      // A member's answers carry their token, so only a visitor's can be asked for ahead.
      if (!signedIn) {
        ask(page.posts ? page.data.slice(1) : page.data);
        if (page.posts) askPosts(page.data[0], page.posts);
      }
      if (signedIn && page.opens) askMine(page.opens);
      if (!Object.keys(localStorage).some((key) => /^sb-.+-auth-token$/.test(key))) {
        ask(page.reads);
        if (page.row) row = askRow(page.row);
      }
    }
    const show = () => {
      draw(page, signedIn);
      if (fill && !signedIn) void row?.then((said) => say(said, fill, page)).catch(() => {});
    };
    if (document.getElementById('root')) show();
    else document.addEventListener('DOMContentLoaded', show, { once: true });
    if (signedIn && page.opens) files = page.opens.files;
    if (page.night && likelyStreet()) {
      files = page.night.files;
      // After the code: they come first in line otherwise, and there is nothing to hang them on yet.
      for (const href of page.night.pictures) {
        document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'preload', as: 'image', crossOrigin: 'anonymous', fetchPriority: 'low', href }));
      }
    }
  } catch { /* The app draws the page either way. */ }
  return files;
}
