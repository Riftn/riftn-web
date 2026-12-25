/**
 * Whether a seller takes new messages, from their own DM setting
 * (Settings > Messages > Who can message me). "No one" and "No new
 * conversations" both hide the Message seller button on products and stores.
 * Signed out we can't ask, so the button shows and opens sign-in.
 */
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { apiCall } from '@/lib/api/dehub/core';

export function useSellerTakesMessages(sellerAddress: string | null | undefined): boolean {
  const { isAuthenticated, walletAddress } = useAuth();
  const addr = (sellerAddress || '').toLowerCase();
  const { data } = useQuery({
    queryKey: ['dm-user-status', 'seller', addr],
    queryFn: async () => {
      const res = await apiCall<any>(`/api/dm/user-status/${addr}`, { method: 'GET', requiresAuth: true });
      const status = res?.data || res?.result || res || {};
      const disables: string[] = Array.isArray(status.disables) ? status.disables.map((d: unknown) => String(d).toUpperCase()) : [];
      return !disables.includes('ALL') && !disables.includes('NEW_DM');
    },
    enabled: isAuthenticated && !!addr,
    staleTime: 5 * 60_000,
  });
  if (!addr) return false;
  if (walletAddress && walletAddress.toLowerCase() === addr) return false;
  if (!isAuthenticated) return true;
  return data === true;
}
