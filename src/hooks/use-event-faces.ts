/** Faces of the first people going to (or interested in) an event. */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { getAccountSummaries, type AccountSummary } from '@/lib/api/dehub/users';
import { buildAvatarUrl } from '@/lib/media-url';

export interface EventFace {
  address: string;
  username: string | null;
  avatarUrl?: string;
}

const FACES = 5;

export function useEventFaces(eventId: string | undefined) {
  return useQuery({
    // Under the guest list's key, so an RSVP refreshes both.
    queryKey: ['event-rsvps', eventId, 'faces'],
    enabled: !!eventId,
    refetchInterval: 30_000,
    queryFn: async (): Promise<EventFace[]> => {
      const { data, error } = await supabase
        .from('community_event_rsvps')
        .select('wallet_address,status')
        .eq('event_id', eventId!)
        .in('status', ['going', 'approved', 'interested'])
        .order('created_at', { ascending: true })
        .limit(50);
      if (error) throw error;
      const isGoing = (status: string) => status !== 'interested';
      const first = [...(data ?? [])]
        .sort((a, b) => Number(isGoing(b.status)) - Number(isGoing(a.status)))
        // A few spare, for accounts that turn out to be banned.
        .slice(0, FACES * 2)
        .map(row => row.wallet_address.toLowerCase());
      const accounts = await getAccountSummaries(first).catch(() => [] as AccountSummary[]);
      const byAddress = new Map(accounts.map(account => [account.address.toLowerCase(), account] as const));
      return first.filter(address => !byAddress.get(address)?.isBanned).slice(0, FACES).map(address => {
        const account = byAddress.get(address);
        return { address, username: account?.username ?? null, avatarUrl: buildAvatarUrl(address, account?.avatarImageUrl || undefined) || undefined };
      });
    },
  });
}
