import { useAppTokens, useAppTokensConfig } from '@/hooks/use-app-tokens';

/**
 * Whether this kind of purchase is paid from the in-app token balance, and whether
 * the balance covers `amount`. `short` stays false until the balance is known,
 * so nobody is told to buy tokens on a slow connection; the server decides.
 */
export function useTokenCheckout(amount: number, open: boolean, kind: 'subscriptions' | 'markets' = 'subscriptions') {
  const { data: config } = useAppTokensConfig();
  const on = config?.enabled === true && config[kind] === true;
  const { data: account } = useAppTokens(on && open);
  const balance = account ? Number(account.balance) : null;
  return { on, balance, short: on && balance !== null && balance < amount };
}
