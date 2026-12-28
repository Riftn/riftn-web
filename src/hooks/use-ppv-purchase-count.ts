/**
 * PPV Purchase Count Hook
 * =======================
 * Fetches the number of purchases for a given PPV token from the Riftn backend.
 */

import { useQuery } from '@tanstack/react-query';
import { getPpvSalesCount } from '@/lib/api/dehub';

export function usePPVPurchaseCount(tokenId: string | undefined) {
  return useQuery({
    queryKey: ['ppv-purchase-count', tokenId],
    enabled: !!tokenId,
    staleTime: 60_000,
    queryFn: async () => (await getPpvSalesCount(tokenId!)).salesCount ?? 0,
    retry: false,
  });
}
