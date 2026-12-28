import { lazyWithRetry, quietly } from '@/lib/lazy-with-retry';
import { warmPostData } from '@/lib/post-warm';

const importPostPage = () => import('@/pages/app/SinglePostPage');

/** One handle for the page and for the post opened over the feed (see profile-page-code.ts). */
export const SinglePostPage = lazyWithRetry(importPostPage);

export function warmPostPage(): void {
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
  void SinglePostPage.warm().catch(() => {});
}

/** The replies under a post, which the page only asks for once it is drawn. */
export const warmComments = () => quietly(() => import('@/components/app/cards/CommentsSection'));

/** A live is on screen and one tap from its room: have the room's code ready. */
export function warmLiveRoom(): void {
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
  void SinglePostPage.warm().then(importPostPage).then(page => page.preloadLiveRoom()).catch(() => {});
}

let pendingInfo: Promise<typeof import('@/pages/app/PostInfoPage')> | undefined;

export function loadPostInfoPage() {
  return pendingInfo ??= import('@/pages/app/PostInfoPage').catch(error => {
    pendingInfo = undefined;
    throw error;
  });
}

/**
 * Open a post's info page: its code and its data both start on the tap, side
 * by side, instead of the data waiting for the code to download and render.
 */
export function openPostInfo(navigate: (to: string) => void, id: string | number): void {
  void loadPostInfoPage().catch(() => {});
  warmPostData(id);
  navigate(`/app/post/${id}/info`);
}
