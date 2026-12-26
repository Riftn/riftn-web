import { SHORTS_FIRST_POST, shortsBatchIndex } from './shorts-rotation';

export function homeReelBatchIndex(posts: number, _columns: number, _totalPosts: number): number {
  return shortsBatchIndex(posts);
}

/** Leave two organic posts after the next reel before suggesting accounts. */
export function homeSuggestedAfter(columns: number): number {
  return columns > 1 ? SHORTS_FIRST_POST + 2 : 3;
}
