import { lazySheet } from '@/lib/lazy-sheet';

/**
 * The followers list, fetched when it opens: with its chat cards and message
 * keys it is a third of what the Notifications page used to load.
 */
export const FollowersListDrawer = lazySheet(() => import('./FollowersListDrawer').then(m => ({ default: m.FollowersListDrawer })));
