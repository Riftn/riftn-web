import { useCallback, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { searchUsers } from '@/lib/api/dehub/users';

/**
 * Finds community members by name. Members come as bare accounts, so a typed
 * name is matched two ways: against the rows already drawn (they hand their
 * name up through `index`), and against the people search, which also reaches
 * members further down the list.
 */
export function useMemberNameSearch(query: string) {
  const q = query.trim().toLowerCase().replace(/^@/, '');
  const settled = useDebouncedValue(q, 250);
  const [names, setNames] = useState<Record<string, string>>({});

  const index = useCallback((address: string, text: string) => {
    const key = address.toLowerCase();
    setNames((prev) => (prev[key] === text ? prev : { ...prev, [key]: text }));
  }, []);

  const { data: found, isFetching } = useQuery({
    queryKey: ['communities', 'member-name-search', settled],
    queryFn: async () => (await searchUsers({ q: settled, limit: 50 })).data.map((user) => (user.address ?? user.wallet_address ?? '').toLowerCase()),
    enabled: settled.length > 1,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  const matches = useCallback((address: string) => {
    if (!q) return true;
    const key = address.toLowerCase();
    return key.includes(q) || !!names[key]?.includes(q) || (settled === q && !!found?.includes(key));
  }, [q, settled, names, found]);

  return { index, matches, searching: q.length > 1 && (settled !== q || isFetching) };
}
