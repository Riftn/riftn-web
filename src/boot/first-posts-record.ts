/**
 * What Home had on top last time, kept small so the page can draw it at once
 * on the next visit. Written by the app (src/lib/save-first-posts.ts), read by
 * index.html (first-posts.ts). There is only a record while Home stands on its
 * normal feed, the one index.html asks for.
 */
import type { FeedRow } from './first-post-card';

export const FIRST_POSTS_KEY = 'dehub.firstPosts';
const DAY = 24 * 60 * 60 * 1000;
/** Who this person hides counts for a week: they can hide people on another device too. */
const MAX_AGE = 7 * DAY;

export interface FirstPostsRecord {
  at: number;
  /** Wallet the posts were loaded for, or null when signed out. */
  viewer: string | null;
  /** Wallets whose posts this viewer blocked or muted. */
  hidden: string[];
  /** Kept by an older version from Immersive's Home when it showed only videos: not today's Home. */
  videosOnly?: boolean;
  rows: FeedRow[];
}

/** The posts themselves are only good for a day. */
export const hasFreshRows = (record: FirstPostsRecord) => Date.now() - record.at < DAY;

export function readFirstPosts(viewer: string | null): FirstPostsRecord | null {
  try {
    const record = JSON.parse(localStorage.getItem(FIRST_POSTS_KEY) || 'null') as FirstPostsRecord | null;
    return record && record.viewer === viewer && Array.isArray(record.rows) && Array.isArray(record.hidden)
      && Date.now() - record.at < MAX_AGE ? record : null;
  } catch {
    return null;
  }
}
