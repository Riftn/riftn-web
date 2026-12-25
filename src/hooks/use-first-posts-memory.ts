import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import type { FeedRow } from '@/boot/first-post-card';

/** A tap older than this is not what the person is waiting for any more. */
const TAP_MAX_AGE = 10_000;

/**
 * The app's side of the first posts that index.html draws (src/boot/first-posts.ts):
 * keeps the top of Home for the next visit, and opens the post somebody
 * already tapped before the app was there.
 */
export function useFirstPostsMemory(items: readonly unknown[] | undefined, usual: boolean, active: boolean, viewer: string | null): void {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  useEffect(() => {
    if (!active || (usual && !items?.length)) return;
    // Late, so it never competes with the first screen. By then the block and
    // mute lists are in as well.
    const timer = setTimeout(() => {
      import('@/lib/save-first-posts').then(({ saveFirstPosts, forgetFirstPosts }) => {
        if (usual) saveFirstPosts(queryClient, viewer, items as FeedRow[]);
        else forgetFirstPosts();
      }).catch(() => {});
    }, 4000);
    return () => clearTimeout(timer);
  }, [active, usual, items, viewer, queryClient]);

  useEffect(() => {
    if (!active) return;
    const w = window as unknown as { __firstPostTap__?: { id: string; at: number } };
    const tap = w.__firstPostTap__;
    w.__firstPostTap__ = undefined;
    if (tap && Date.now() - tap.at < TAP_MAX_AGE) navigate(`/app/post/${tap.id}`, { state: { fromFeed: true } });
    // Only the page's own first Home can have such a tap.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
