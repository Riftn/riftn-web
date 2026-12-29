import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/** Who is talking on a stage right now, the host first. */
export function useStageSpeakers(spaceId: string | undefined) {
  return useQuery({
    queryKey: ['story-stage-speakers', spaceId],
    enabled: !!spaceId,
    queryFn: async () => {
      const { data } = await supabase.from('space_participants')
        .select('wallet_address, username, avatar, role')
        .eq('space_id', spaceId!).in('role', ['host', 'co_host', 'speaker']).is('left_at', null).limit(9);
      return (data ?? []).sort((a, b) => Number(b.role === 'host') - Number(a.role === 'host'));
    },
    refetchInterval: 10_000,
    retry: false,
  });
}
