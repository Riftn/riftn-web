/**
 * The first posts of the Videos and Images tab and of a profile, asked for
 * before the app is there (src/boot/page-start.ts, src/boot/first-profile.ts)
 * and taken over by the feed that shows them.
 */
type Posts = Promise<unknown>;
type PostsWindow = Window & { __pagePosts?: { url: string; answer: Posts } };

export function holdPagePosts(url: string, answer: Posts): void {
  (window as PostsWindow).__pagePosts = { url, answer };
}

/** The same answer for whoever draws from it before the feed takes it. */
export const pagePostsAhead = () => (window as PostsWindow).__pagePosts?.answer;

/** The answer to exactly this address, once. Null inside it means: ask again. */
export function takePagePosts(url: string): Posts | null {
  const held = (window as PostsWindow).__pagePosts;
  if (held?.url !== url) return null;
  delete (window as PostsWindow).__pagePosts;
  return held.answer;
}

/**
 * The one row a page is about (a Stage, a community), asked for early the same
 * way. The page starts with it when it is there already: drawing its loading
 * look first, only to replace it at once, costs a phone half a second.
 */
type RowWindow = Window & { __pageRow?: { path: string; at: number; answer: Promise<unknown>; row?: unknown } };
/** Whoever comes back to the page later gets a new one. */
const ROW_FRESH_MS = 15_000;

export function holdPageRow(answer: Promise<unknown>): void {
  const held: RowWindow['__pageRow'] = { path: location.pathname, at: performance.now(), answer };
  (window as RowWindow).__pageRow = held;
  void answer.then((row) => { held.row = row; });
}

const heldRow = () => {
  const held = (window as RowWindow).__pageRow;
  return held?.path === location.pathname && performance.now() - held.at < ROW_FRESH_MS ? held : undefined;
};
/** That row, when it is here. */
export const pageRow = <T>() => (heldRow()?.row ?? undefined) as T | undefined;
/** The same row while it is still on its way, for code that depends on what it says. */
export const pageRowAhead = <T>() => heldRow()?.answer as Promise<T | null> | undefined;
/** That row once it comes, for whoever asks first. Null inside it means: ask again. */
export function takePageRow<T>(): Promise<T | null> | null {
  const held = heldRow();
  delete (window as RowWindow).__pageRow;
  return (held?.answer ?? null) as Promise<T | null> | null;
}

/** Public reads of the database the page's first look needs as well (src/boot/page-row.ts), kept for the app's own read of the same address. */
type ReadsWindow = Window & { __pageReads?: Record<string, Promise<Response>> };
export function holdPageRead<T>(url: string): Promise<T | null> {
  const answer = fetch(url, { signal: AbortSignal.timeout?.(8000) });
  ((window as ReadsWindow).__pageReads ??= {})[url] = answer;
  return answer.then((response) => (response.ok ? response.clone().json() : null)).catch(() => null);
}

/** Once. Null inside it means: ask again. */
export function takePageRead(url: string): Promise<Response | null> | null {
  const held = typeof window === 'undefined' ? undefined : (window as ReadsWindow).__pageReads;
  const answer = held?.[url];
  if (!answer) return null;
  delete held[url];
  return answer.then((response) => (response.ok ? response : null)).catch(() => null);
}

/** The name a member's own answer is held under. Their token is in it, so it is never handed to another account. */
export const ownAnswer = (url: string) => `${url}#${localStorage.getItem('dehub_token')}`;

/** What the picture of a video card and a tile of the photo wall choose from. The early picture has to be the same file. */
export const VIDEO_POSTER_WIDTHS = [320, 480, 640, 960, 1280];
export const VIDEO_POSTER_SIZES = '(min-width: 1024px) 600px, 100vw';
export const IMAGE_TILE_WIDTHS = [192, 256, 360, 480, 736];
