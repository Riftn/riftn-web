import type { QueryClient } from '@tanstack/react-query';
import type { FeedRow } from '@/boot/first-post-card';
import { FIRST_POSTS_KEY, type FirstPostsRecord } from '@/boot/first-posts-record';
import { getDeletedPostIds } from '@/lib/deleted-posts-store';
import { homePostVisible } from '@/lib/home-post-visibility';

/** Two cards fit on a phone's first screen; the rest covers a new block or a deleted post. */
const ROWS = 4;
/** More than the six lines a closed text post shows. */
const MAX_TEXT = 1000;

let last = '';

/** A row without the parts its card does not show on the first screen. */
function slim(row: FeedRow): FeedRow {
  const out: FeedRow = { ...row };
  if (typeof row.description === 'string') out.description = row.description.slice(0, MAX_TEXT);
  if (row.articleBody) out.articleBody = true;
  if (row.quotedPost) out.quotedPost = { contentRating: row.quotedPost.contentRating };
  return out;
}

/**
 * Keep the top of the normal Home feed for the next visit, so index.html can
 * draw it before the app is loaded. Signed in, that takes the block and mute
 * lists: a hidden person must never show, not even for a second. False when
 * those are not there yet.
 */
export function saveFirstPosts(queryClient: QueryClient, viewer: string | null, items: FeedRow[], videosOnly = false): boolean {
  const lists = ['block-list', 'mute-list'].map(key => queryClient.getQueryData<{ address: string }[]>([key]));
  if (viewer && lists.some(list => !list)) return false;
  const hidden = viewer ? lists.flatMap(list => list!.map(person => person.address.toLowerCase())) : [];
  const deleted = getDeletedPostIds();
  const rows = items
    .filter(row => homePostVisible(row, false) && !deleted.has(String(row.tokenId)) && !hidden.includes(String(row.minter).toLowerCase()))
    .slice(0, ROWS);
  if (!rows.length) return true;
  const key = JSON.stringify([viewer, hidden, videosOnly, rows.map(row => [row.tokenId, row.updatedAt])]);
  if (key === last) return true;
  try {
    const record: FirstPostsRecord = { at: Date.now(), viewer, hidden, ...(videosOnly && { videosOnly }), rows: rows.map(slim) };
    localStorage.setItem(FIRST_POSTS_KEY, JSON.stringify(record));
    last = key;
  } catch {
    // Storage is full or blocked: the next visit starts with the grey boxes.
  }
  return true;
}

/** Home shows something else than its normal feed: the next visit must not open on it. */
export function forgetFirstPosts(): void {
  last = '';
  try { localStorage.removeItem(FIRST_POSTS_KEY); } catch { /* nothing kept */ }
}
