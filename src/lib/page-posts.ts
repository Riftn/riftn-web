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

/** The answer to exactly this address, once. Null inside it means: ask again. */
export function takePagePosts(url: string): Posts | null {
  const held = (window as PostsWindow).__pagePosts;
  if (held?.url !== url) return null;
  delete (window as PostsWindow).__pagePosts;
  return held.answer;
}

/** The name a member's own answer is held under. Their token is in it, so it is never handed to another account. */
export const ownAnswer = (url: string) => `${url}#${localStorage.getItem('dehub_token')}`;

/** What the picture of a video card and a tile of the photo wall choose from. The early picture has to be the same file. */
export const VIDEO_POSTER_WIDTHS = [320, 480, 640, 960, 1280];
export const VIDEO_POSTER_SIZES = '(min-width: 1024px) 600px, 100vw';
export const IMAGE_TILE_WIDTHS = [192, 256, 360, 480, 736];
