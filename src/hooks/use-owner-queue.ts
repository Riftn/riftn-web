import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useAccountDraftKey } from '@/hooks/use-draft-state';
import { getMyScheduledPosts } from '@/lib/api/dehub/scheduled';
import { DRAFTS_STORAGE_KEY, loadDraftsFromDb, loadDraftsLocal } from '@/features/post/lib/saved-drafts';

/** Your saved drafts, for the Drafts tab and its count. Off for anyone else. */
export function useMyDrafts(enabled: boolean) {
  const { walletAddress } = useAuth();
  const owner = enabled ? walletAddress?.toLowerCase() || null : null;
  const draftsKey = useAccountDraftKey(DRAFTS_STORAGE_KEY);

  return useQuery({
    queryKey: ['my-post-drafts', owner, draftsKey],
    enabled: !!owner,
    staleTime: 0,
    queryFn: async () => {
      const local = loadDraftsLocal(draftsKey);
      const remote = owner ? await loadDraftsFromDb(owner) : [];
      // Same fold as the composer: the server's drafts plus anything only
      // this browser has (saved signed out or offline), newest first.
      const seen = new Set(remote.map((d) => d.id));
      return [...remote, ...local.filter((d) => !seen.has(d.id))]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, 10);
    },
  });
}

/** Your posts still waiting to go out; the same query as the Planned page. */
export function useMyScheduledPosts(enabled: boolean) {
  const { walletAddress } = useAuth();
  return useQuery({
    queryKey: ['planned-posts', walletAddress],
    queryFn: getMyScheduledPosts,
    enabled: enabled && !!walletAddress,
    staleTime: 15_000,
  });
}
