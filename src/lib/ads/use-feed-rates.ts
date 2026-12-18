import { useQuery } from '@tanstack/react-query';
import { NO_BADGE_TIER, POVR_TIERS } from './povr';
import { feedRates } from './plan';

export const managerRates = [{ ...NO_BADGE_TIER, min: 0 }, ...POVR_TIERS];

export function useFeedRates(enabled = true) {
  return useQuery({
    queryKey: ['advertise', 'feed-rates'],
    enabled,
    queryFn: async ({ signal }) => {
      const response = await fetch('/ad-rates.json', { cache: 'no-store', signal });
      if (!response.ok) throw new Error('Rates unavailable');
      return feedRates(await response.json(), managerRates);
    },
    staleTime: 60_000,
    refetchInterval: enabled ? 60_000 : false,
    retry: 1,
  });
}
