import { lazyWithRetry } from '@/lib/lazy-with-retry';

/**
 * The profile page. One shared handle: whoever warms it (Home at rest, a
 * finger on a face) and whoever draws it meet on the same load, so once it is
 * in hand a profile renders like a plain import, with no placeholder first.
 */
export const ProfilePage = lazyWithRetry(() => import('@/pages/app/ProfilePage'));
