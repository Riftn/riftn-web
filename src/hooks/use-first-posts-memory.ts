import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import type { FeedRow } from '@/boot/first-post-card';

/** A tap older than this is not what the person is waiting for any more. */
const TAP_MAX_AGE = 10_000;
/** Late, so keeping the posts never competes with the first screen. */
const KEEP_AFTER_MS = 4000;

/**
 * The app's side of the first posts that index.html draws (src/boot/first-posts.ts):
 * keeps the top of Home for the next visit, and opens the post somebody
 * already tapped before the app was there.
 */
export function useFirstPostsMemory(items: readonly unknown[] | undefined, usual: boolean, active: boolean, viewer: string | null, videosOnly = false): void {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  useEffect(() => {
    if (!active || (usual && !items?.length)) return;
    let timer: ReturnType<typeof setTimeout>;
    let gone = false;
    const keep = (tries: number) => {
      timer = setTimeout(() => {
        import('@/lib/save-first-posts').then(({ saveFirstPosts, forgetFirstPosts }) => {
          if (gone) return;
          if (!usual) forgetFirstPosts();
          // On a slow line the block and mute lists can come later still.
          else if (!saveFirstPosts(queryClient, viewer, items as FeedRow[], videosOnly) && tries > 1) keep(tries - 1);
        }).catch(() => {});
      }, KEEP_AFTER_MS);
    };
    keep(5);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [active, usual, items, viewer, videosOnly, queryClient]);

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
