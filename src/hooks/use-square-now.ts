import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { shown, useHiddenPeople, type PlaceFace } from '@/hooks/use-game-lobbies';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { API_ORIGIN } from '@/lib/api/api-origin';

/** `faces` are public accounts only, hosts first. Missing from an older server. */
export type SquareNow = { people: number; halls: { name: string; title: string }[]; faces?: PlaceFace[] };

function useSquare() {
  const kids = useKidsModeLock();
  const query = useQuery({
    queryKey: ['square-now'], refetchInterval: 30_000, enabled: !kids,
    queryFn: async (): Promise<SquareNow> => {
      const reply = await fetch(`${API_ORIGIN}/api/square`);
      if (!reply.ok) throw new Error(`square ${reply.status}`);
      return reply.json();
    },
  });
  return { kids, query };
}

/** Who is in the town hall square right now. The square is closed in Kids Mode. */
export function useSquareNow() {
  const { kids, query } = useSquare();
  return { kids, now: query.data };
}

/** The same for the activity bar: nothing while it is empty, and nobody the reader blocked or muted. */
export function useSquareCrowd() {
  const { kids, query: { data, isLoading, failureCount } } = useSquare();
  const people = kids ? 0 : data?.people ?? 0;
  const hidden = useHiddenPeople(people > 0 && !!data?.faces?.length);
  const square = useMemo((): SquareNow | null =>
    data && people > 0 ? { people, halls: data.halls ?? [], faces: hidden ? shown(data.faces, hidden) : [] } : null, [data, people, hidden]);
  // One failed try is enough to go on without it.
  return { square, loading: isLoading && !failureCount };
}
