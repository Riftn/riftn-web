import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { getAgeCheck } from '@/lib/api/dehub/age-check';

export const ageCheckKey = (wallet: string | null | undefined) => ['age-check', wallet];

/**
 * Where this account stands with the age check, so an ID that is waiting shows
 * as waiting. Quiet when the answer can't be had: the check itself says so.
 */
export function useAgeCheckStatus(enabled: boolean) {
  const { walletAddress, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ageCheckKey(walletAddress),
    queryFn: getAgeCheck,
    enabled: enabled && isAuthenticated && !!walletAddress,
    staleTime: 60_000,
    retry: false,
  });
}
