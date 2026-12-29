import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { translateCopy } from '@/i18n/copy';
import { APP_TOKENS_QUERY_KEY } from '@/hooks/use-app-tokens';
import { getMyPremium, getPremiumOnSale, type PremiumMe } from '@/lib/api/dehub/premium';

/** The signed-in person's Premium, and one way to change it. */
export function usePremium() {
  const { walletAddress, isAuthenticated } = useAuth();
  const client = useQueryClient();
  const queryKey = ['premium-me', walletAddress?.toLowerCase()];
  const { data: me } = useQuery({ queryKey, queryFn: getMyPremium, enabled: isAuthenticated && !!walletAddress, staleTime: 30_000, retry: 1 });
  const { data: onSale = false } = useQuery({ queryKey: ['premium-on-sale'], queryFn: getPremiumOnSale, staleTime: 60_000, retry: 1 });

  const change = useMutation({
    mutationFn: (act: () => Promise<PremiumMe>) => act(),
    onSuccess: (next) => {
      client.setQueryData(queryKey, next);
      void client.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] });
      void client.invalidateQueries({ queryKey: ['subscription-credits'] });
    },
    onError: (error: Error) => {
      toast.error(error.message || translateCopy('premiumPlan.failed', { defaultValue: 'That did not work. Try again.' }));
      void client.invalidateQueries({ queryKey });
    },
  });
  return { me: isAuthenticated ? me : undefined, onSale, change };
}
