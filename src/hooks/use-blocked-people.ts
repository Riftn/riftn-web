import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { getBlockListPaginated, getBlockedBy } from '@/lib/api/dehub/blocks';

const PAGE = 50;
const NOBODY: ReadonlySet<string> = new Set();

async function addresses(read: (page: number, limit: number) => Promise<{ pages: number; items: { address: string }[] }>) {
  const found: string[] = [];
  for (let page = 1; page <= 20; page++) {
    const { items, pages } = await read(page, PAGE);
    found.push(...items.map((person) => person.address.toLowerCase()));
    if (page >= pages) break;
  }
  return found;
}

/**
 * Everyone on either side of a block with the signed-in account: the people it
 * blocked and the people who blocked it. Feeds are filtered on the server; this
 * is for lists that come from somewhere else (chat lines as they arrive, the
 * Build board).
 *
 * The key sits under ['block-list'], so a new block or an unblock refreshes it.
 */
export function useBlockedPeople(): ReadonlySet<string> {
  const { isAuthenticated, walletAddress } = useAuth();
  const { data } = useQuery({
    queryKey: ['block-list', 'both-ways', walletAddress?.toLowerCase()],
    queryFn: async () => {
      const [mine, theirs] = await Promise.all([addresses(getBlockListPaginated), addresses(getBlockedBy)]);
      return [...mine, ...theirs];
    },
    enabled: isAuthenticated && !!walletAddress,
    staleTime: 5 * 60_000,
  });
  return useMemo(() => (data?.length ? new Set(data) : NOBODY), [data]);
}
