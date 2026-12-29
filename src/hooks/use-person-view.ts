/**
 * What you and one person see of each other, and the four switches for it.
 * "Their posts" off is a mute: quiet, one-way, and never the block of
 * `use-block-author`, which cuts both ways and shows on their profile.
 */
import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { getHiddenPeople, getPersonView, setPersonView, type PersonView } from '@/lib/api/dehub/person-view';
import { lowerAddress, pruneNftPages, pruneUnifiedPages } from '@/lib/feed-prune';

export const HIDDEN_PEOPLE_KEY = 'hidden-people';

/** People whose posts you turned off (a mute), for lists the server doesn't filter, such as the Build board. */
export function useMutedPeople(): ReadonlySet<string> {
  const { isAuthenticated, walletAddress } = useAuth();
  const { data } = useQuery({
    queryKey: [HIDDEN_PEOPLE_KEY, walletAddress?.toLowerCase()],
    queryFn: getHiddenPeople,
    enabled: isAuthenticated && !!walletAddress,
    staleTime: 60_000,
  });
  return useMemo(() => new Set((data ?? []).filter((person) => !person.theirPosts).map((person) => lowerAddress(person.address))), [data]);
}

/** Their posts leave the feeds where they sit: a refetch would send the reader back to the top. */
function dropPosts(client: QueryClient, address: string) {
  for (const query of client.getQueryCache().findAll({ queryKey: ['unified-feed'] })) {
    client.setQueryData(query.queryKey, (old: InfiniteData<{ items?: { minter?: string }[] }> | undefined) => pruneUnifiedPages(old, address));
  }
  for (const query of client.getQueryCache().findAll({ queryKey: ['dehub-feed'] })) {
    client.setQueryData(query.queryKey, (old: InfiniteData<{ data?: { minter?: string; creator?: { id?: string } }[] }> | undefined) => pruneNftPages(old, address));
  }
}

export function usePersonView(person: string, onChange?: (change: Partial<PersonView>) => void) {
  const { t } = useTranslation();
  const { walletAddress, isAuthenticated } = useAuth();
  const client = useQueryClient();
  const address = lowerAddress(person);
  const key = ['person-view', lowerAddress(walletAddress), address];
  const query = useQuery({ queryKey: key, queryFn: () => getPersonView(address), enabled: isAuthenticated && !!address, refetchOnMount: 'always', retry: 1 });

  const change = useMutation({
    mutationFn: (next: Partial<PersonView>) => setPersonView(address, next),
    onMutate: async (next) => {
      await client.cancelQueries({ queryKey: key });
      const before = client.getQueryData<PersonView>(key);
      if (before) client.setQueryData<PersonView>(key, { ...before, ...next });
      return { before };
    },
    onSuccess: (view, next) => {
      client.setQueryData(key, view);
      if (next.theirPosts === false) dropPosts(client, address);
      const stale = ['mute-list', HIDDEN_PEOPLE_KEY];
      if (next.theirPosts) stale.push('unified-feed', 'dehub-feed');
      if (next.theirPosts !== undefined || next.theirStories !== undefined) stale.push('story-shelf');
      for (const group of stale) void client.invalidateQueries({ queryKey: [group] });
      onChange?.(next);
    },
    onError: (error: Error & { httpStatus?: number }, next, context) => {
      if (context?.before) client.setQueryData(key, context.before);
      toast.error(next.myPosts === false && error.httpStatus === 409
        ? t('hidePerson.paying', { defaultValue: 'They pay for your plan, so they keep seeing your posts.' })
        : t('common.tryAgain', { defaultValue: 'Try again' }));
    },
  });
  return { view: query.data, failed: query.isLoadingError, retry: query.refetch, change: change.mutate, saving: change.isPending };
}
