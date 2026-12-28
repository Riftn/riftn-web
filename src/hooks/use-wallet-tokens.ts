/**
 * Hook for fetching wallet token balances
 * Prefetches all chains for instant switching.
 */

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useWalletAddresses } from '@/hooks/use-wallet-addresses';
import { getAllTokenBalances, type WalletToken } from '@/lib/wallet/tokens';
import { getSolanaTokenBalances } from '@/lib/wallet/solana-tokens';
import type { ChainId } from '@/components/app/ChainSelector';
import { BASE_CHAIN_ID, BNB_CHAIN_ID, ETH_CHAIN_ID } from '@/lib/contracts/dhb-token';
import { ROBINHOOD_CHAIN_ID } from '@/lib/chains/robinhood';
import { ARC_CHAIN_ID } from '@/lib/chains/arc';
import { readWalletBalance } from '@/lib/wallet/read-timeout';

const ALL_CHAINS: ChainId[] = [BASE_CHAIN_ID, BNB_CHAIN_ID, ETH_CHAIN_ID, ROBINHOOD_CHAIN_ID, ARC_CHAIN_ID];

/**
 * Hook to get tokens across ALL chains (for total balance computation)
 */
export function useAllChainsTokens() {
  const { walletAddress, isAuthenticated } = useAuth();

  const baseQuery = useQuery<WalletToken[]>({
    queryKey: ['wallet-tokens', walletAddress?.toLowerCase(), BASE_CHAIN_ID],
    queryFn: () => readWalletBalance(getAllTokenBalances(walletAddress!, BASE_CHAIN_ID)),
    enabled: !!walletAddress && isAuthenticated,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const bnbQuery = useQuery<WalletToken[]>({
    queryKey: ['wallet-tokens', walletAddress?.toLowerCase(), BNB_CHAIN_ID],
    queryFn: () => readWalletBalance(getAllTokenBalances(walletAddress!, BNB_CHAIN_ID)),
    enabled: !!walletAddress && isAuthenticated,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const ethQuery = useQuery<WalletToken[]>({
    queryKey: ['wallet-tokens', walletAddress?.toLowerCase(), ETH_CHAIN_ID],
    queryFn: () => readWalletBalance(getAllTokenBalances(walletAddress!, ETH_CHAIN_ID)),
    enabled: !!walletAddress && isAuthenticated,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });

  // Robinhood custom tokens use the public chain RPC and do not depend on the
  // stream contracts being configured, so they remain available while those
  // contracts are rolled out separately.
  const robinhoodQuery = useQuery<WalletToken[]>({
    queryKey: ['wallet-tokens', walletAddress?.toLowerCase(), ROBINHOOD_CHAIN_ID],
    queryFn: () => readWalletBalance(getAllTokenBalances(walletAddress!, ROBINHOOD_CHAIN_ID)),
    enabled: !!walletAddress && isAuthenticated,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const arcQuery = useQuery<WalletToken[]>({
    queryKey: ['wallet-tokens', walletAddress?.toLowerCase(), ARC_CHAIN_ID],
    queryFn: () => readWalletBalance(getAllTokenBalances(walletAddress!, ARC_CHAIN_ID)),
    enabled: !!walletAddress && isAuthenticated,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });

  /**
   * Solana holdings, read at the same address Receive hands out: Riftn's own
   * Solana wallet, or the linked one. No connected wallet is needed, so someone
   * signed in with Google still sees what they hold.
   *
   * Its own query rather than a branch inside `getAllTokenBalances`, because
   * nothing about the EVM path applies: no wagmi, no ERC20 calls, no
   * CHAIN_CONFIGS entry. It also fails independently — a Solana RPC that is
   * rate-limiting must not stop Base and BNB balances rendering.
   */
  const { solana: solanaAddress } = useWalletAddresses();
  const solanaQuery = useQuery<WalletToken[]>({
    queryKey: ['wallet-tokens', 'solana', solanaAddress],
    queryFn: () => getSolanaTokenBalances(solanaAddress),
    enabled: !!solanaAddress && isAuthenticated,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const allTokens = useMemo(() => [
    ...(baseQuery.data ?? []),
    ...(bnbQuery.data ?? []),
    ...(ethQuery.data ?? []),
    ...(robinhoodQuery.data ?? []),
    ...(arcQuery.data ?? []),
    ...(solanaQuery.data ?? []),
  ], [baseQuery.data, bnbQuery.data, ethQuery.data, robinhoodQuery.data, arcQuery.data, solanaQuery.data]);

  // Solana is excluded on purpose: it is optional (most accounts have no
  // linked address) and slower, and gating the whole wallet's skeleton on it
  // would delay balances that are already in hand.
  const isLoading = baseQuery.isLoading || bnbQuery.isLoading || ethQuery.isLoading || robinhoodQuery.isLoading;

  const chains = [
    { name: 'Base', query: baseQuery }, { name: 'BNB Chain', query: bnbQuery },
    { name: 'Ethereum', query: ethQuery }, { name: 'Robinhood', query: robinhoodQuery },
    { name: 'Arc', query: arcQuery }, { name: 'Solana', query: solanaQuery },
  ];
  const failedChains = chains.filter(({ query }) => query.isError || query.data?.some(token => token.balanceUnavailable)).map(({ name }) => name);
  const refetch = () => Promise.all(chains.filter(({ name }) => name !== 'Solana' || !!solanaAddress).map(({ query }) => query.refetch()));
  return { allTokens: isAuthenticated && walletAddress ? allTokens : [], isLoading, failedChains, refetch };
}
