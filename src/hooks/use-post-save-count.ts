/**
 * How many people saved (bookmarked) a post, from GET /api/save-counts.
 *
 * Coalesced like the tip count: every request in one 50ms tick becomes one
 * call for up to 50 posts. The cache is per post (['post-save-count', id]),
 * so the viewer's own Save can patch it by one straight away.
 */
import { useQuery, type QueryClient } from '@tanstack/react-query';
import { apiCall } from '@/lib/api/dehub/core';

const pending = new Map<string, Array<(count: number) => void>>();
let timer: ReturnType<typeof setTimeout> | null = null;

function flush() {
  timer = null;
  const batch = new Map(pending);
  pending.clear();
  const ids = [...batch.keys()];
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    apiCall<{ counts?: Record<string, number> }>(`/api/save-counts?tokenIds=${chunk.join(',')}`)
      .then(res => res?.counts ?? {})
      .catch(() => ({} as Record<string, number>))
      .then(counts => chunk.forEach(id => batch.get(id)?.forEach(resolve => resolve(Number(counts[id]) || 0))));
  }
}

function requestSaveCount(tokenId: string): Promise<number> {
  return new Promise(resolve => {
    const list = pending.get(tokenId) ?? [];
    list.push(resolve);
    pending.set(tokenId, list);
    if (!timer) timer = setTimeout(flush, 50);
  });
}

export const saveCountKey = (tokenId: string | number) => ['post-save-count', String(tokenId)] as const;

export function usePostSaveCount(tokenId?: string | number) {
  const id = tokenId != null && /^\d+$/.test(String(tokenId)) ? String(tokenId) : '';
  const query = useQuery({
    queryKey: saveCountKey(id),
    queryFn: () => requestSaveCount(id),
    enabled: !!id,
    staleTime: 5 * 60_000,
  });
  return query.data ?? 0;
}

/** The viewer's own Save or unsave, shown at once. */
export function bumpSaveCount(client: QueryClient, tokenId: string | number, delta: 1 | -1) {
  client.setQueryData<number>(saveCountKey(tokenId), prev => Math.max(0, (prev ?? 0) + delta));
}
