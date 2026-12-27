import { SHORTS_FIRST_POST, shortsBatchIndex } from './shorts-rotation';

const discovery = ['games', 'live', 'radio', 'members', 'suggestions', 'leaderboard'] as const;

/** One Shorts batch per complete row. Rotate two discovery shelves every three rows. */
export function immersiveShelves(row: number) {
  const pair = Math.floor((row - 1) / 3) * 2;
  const phase = (row - 1) % 3;
  if (phase === 0) return ['shorts'] as const;
  const extra = discovery[(pair + phase - 1) % discovery.length];
  return phase === 1 ? [extra, 'shorts'] as const : ['shorts', extra] as const;
}

export function homeReelBatchIndex(posts: number, _columns: number, _totalPosts: number): number {
  return shortsBatchIndex(posts);
}

/** Leave two organic posts after the next reel before suggesting accounts. */
export function homeSuggestedAfter(columns: number): number {
  return columns > 1 ? SHORTS_FIRST_POST + 2 : 3;
}
