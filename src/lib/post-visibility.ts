import type { PostVisibility } from '@/lib/api/dehub/types';

/**
 * Who new posts go to when the composer is opened. Settings > Privacy saves it
 * as `customs.defaultPostVisibility`, where 'private' means followers only.
 */
export function getDefaultVisibility(customs: Record<string, unknown> | null | undefined): PostVisibility {
  return customs?.defaultPostVisibility === 'private' ? 'followers' : 'public';
}
