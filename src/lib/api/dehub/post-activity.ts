import { apiCall } from './core';

/**
 * What people did on a post besides commenting: likes and reactions (only
 * from people who keep their likes public), reposts, and reports. A report
 * never carries a name, so the reporter stays anonymous.
 */
export interface PostActivityLine {
  id: string;
  type: 'reaction' | 'repost' | 'report';
  at: string;
  reaction?: string;
  /** Badge weight of the like: "left 14 likes". */
  weight?: number;
  address?: string;
  username?: string;
  displayName?: string;
  avatarImageUrl?: string;
}

export async function getPostActivity(tokenId: string | number): Promise<PostActivityLine[]> {
  const res = await apiCall<{ result?: boolean; lines?: PostActivityLine[] }>('/api/post-activity', {
    params: { tokenId },
    timeoutMs: 8000,
  });
  return Array.isArray(res?.lines) ? res.lines : [];
}
