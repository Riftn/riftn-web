import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { NO_BADGE_TIER, POVR_TIERS } from './povr';
import { feedRates } from './plan';

export const managerRates = [{ ...NO_BADGE_TIER, min: 0 }, ...POVR_TIERS];

export function useFeedRates(enabled = true) {
  return useQuery({
    queryKey: ['advertise', 'feed-rates'],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke('ads-serve?action=rates', { method: 'GET' });
      if (error) throw error;
      return feedRates(data, managerRates);
    },
    // Revalidate the quote when entering Ads Manager, even after a short visit.
    staleTime: 0,
    refetchInterval: enabled ? 60_000 : false,
    retry: 1,
  });
}
