import { useQuery } from '@tanstack/react-query';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { API_ORIGIN } from '@/lib/api/api-origin';

type SquareNow = { people: number; halls: { name: string; title: string }[] };

/** Who is in the town hall square right now. The square is closed in Kids Mode. */
export function useSquareNow() {
  const kids = useKidsModeLock();
  const { data } = useQuery({
    queryKey: ['square-now'], refetchInterval: 30_000, enabled: !kids,
    queryFn: async (): Promise<SquareNow> => {
      const reply = await fetch(`${API_ORIGIN}/api/square`);
      if (!reply.ok) throw new Error(`square ${reply.status}`);
      return reply.json();
    },
  });
  return { kids, now: data };
}
