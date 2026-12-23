import { useCallback, useContext } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AuthContext } from '@/contexts/AuthContext';
import { APP_TOKENS_QUERY_KEY, useAppTokens, useAppTokensEnabled } from '@/hooks/use-app-tokens';
import { payInChat } from '@/lib/chat-token-pay';

/**
 * Chat payments from the in-app balance. `enabled` is the server's switch;
 * `balance` is null until it is known, and only read when asked for.
 */
export function useChatTokenPay(readBalance = false) {
  const enabled = useAppTokensEnabled();
  const queryClient = useQueryClient();
  const me = useContext(AuthContext)?.walletAddress?.toLowerCase();
  const { data: account, isLoading } = useAppTokens(enabled && readBalance);
  const balance = enabled && account ? Math.floor(Number(account.balance) * 100) / 100 : null;

  const pay = useCallback(async (input: { ref: string; to: string; amount: number }): Promise<string> => {
    const paid = await payInChat(input);
    if (paid.balance != null) {
      queryClient.setQueryData([APP_TOKENS_QUERY_KEY, me], (old: { balance: string } | undefined) => old ? { ...old, balance: paid.balance } : old);
    }
    void queryClient.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] });
    return paid.receipt;
  }, [queryClient, me]);

  return { enabled, balance, balanceLoading: enabled && readBalance && isLoading, pay };
}
