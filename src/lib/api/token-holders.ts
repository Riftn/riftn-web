/**
 * Token Holders Utility
 * =====================
 * Queries on-chain data to get fraction holders for Riftn NFTs.
 * Each token has 1000 fractions that can be owned by different wallets.
 */

import type { Address, Hex } from 'viem';
import { supabase } from '@/integrations/supabase/client';
import { translateCopy as _translateCopy } from '@/i18n/copy';

export interface TokenHolder {
  address: string;
  balance: number;
  percentage: number;
}

// Riftn NFT Contract addresses per chain
export const DEHUB_CONTRACTS: Record<number, Address> = {
  8453: '0x9f8012074d27F8596C0E5038477ACB52057BC934', // Base
  56: '0x1065F5922a336C75623B55D22c4a0C760efCe947',   // BNB Chain
};

// Total fractions per token
export const TOTAL_FRACTIONS = 1000;

// ERC-1155 balanceOf ABI for querying current holdings
const BALANCE_OF_ABI = [{
  name: 'balanceOf',
  type: 'function',
  stateMutability: 'view',
  inputs: [
    { type: 'address', name: 'account' },
    { type: 'uint256', name: 'id' }
  ],
  outputs: [{ type: 'uint256', name: '' }]
}] as const;

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';
const QUERY_TIMEOUT_MS = 15000; // 15 second timeout (increased for Alchemy)
const RECENT_BLOCKS = 500_000n; // ~2 weeks on Base
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minute cache TTL

// Cache RPC endpoints to avoid repeated edge function calls
let cachedEndpoints: { base: string; bsc: string } | null = null;

// LocalStorage cache for token holders (persists across sessions)
interface CachedHolders {
  block: string;
  holders: TokenHolder[];
  timestamp: number;
}

function getCacheKey(tokenId: number | string, chainId: number): string {
  return `token-holders-${chainId}-${tokenId}`;
}

function getCachedHolders(tokenId: number | string, chainId: number, block: bigint): TokenHolder[] | null {
  try {
    const key = getCacheKey(tokenId, chainId);
    const cached = localStorage.getItem(key);
    if (!cached) return null;
    
    const parsed: CachedHolders = JSON.parse(cached);
    const age = Date.now() - parsed.timestamp;
    
    if (parsed.block === String(block) && age < CACHE_TTL_MS) {
      console.log(`[TokenHolders] Using cached data (${Math.round(age / 1000)}s old)`);
      return parsed.holders;
    }
    
    return null;
  } catch {
    return null;
  }
}

/** Drop the saved owner list of one token (every chain), after a trade. */
export function forgetTokenHolders(tokenId: number | string): void {
  try {
    for (const chainId of Object.keys(DEHUB_CONTRACTS)) localStorage.removeItem(getCacheKey(tokenId, Number(chainId)));
  } catch {
    // Storage off: nothing saved to drop.
  }
}

/**
 * Everyone who ever traded this post's fractions on the market, plus the
 * creator. The transfer scan below only reaches back ~2 weeks, so a buyer
 * from before then (or the creator, whose mint is older) fell off the owner
 * list while still holding. Their balance is read like any other address,
 * so someone who sold out still drops off.
 */
async function knownParticipants(tokenId: number | string): Promise<string[]> {
  try {
    const { data } = await supabase
      .from('fraction_trades')
      .select('seller_address,buyer_address')
      .eq('token_id', String(tokenId))
      .limit(1000);
    const out: string[] = [];
    for (const row of (data || []) as { seller_address?: string | null; buyer_address?: string | null }[]) {
      if (row.seller_address) out.push(row.seller_address);
      if (row.buyer_address) out.push(row.buyer_address);
    }
    return out;
  } catch {
    return [];
  }
}

function setCachedHolders(tokenId: number | string, chainId: number, block: bigint, holders: TokenHolder[]): void {
  try {
    const key = getCacheKey(tokenId, chainId);
    const cached: CachedHolders = {
      block: String(block),
      holders,
      timestamp: Date.now(),
    };
    localStorage.setItem(key, JSON.stringify(cached));
  } catch {
    // localStorage might be full or disabled
  }
}

const RPC_SESSION_KEY = 'dehub_rpc_endpoints';
const FALLBACK_ENDPOINTS = { base: 'https://mainnet.base.org', bsc: 'https://bsc-dataseed1.binance.org' };

/**
 * Fetch RPC endpoints — cached in sessionStorage to avoid repeated edge function calls.
 */
async function getRpcEndpoints(): Promise<{ base: string; bsc: string }> {
  if (cachedEndpoints) return cachedEndpoints;

  // Check sessionStorage first (shared with dhb-token.ts)
  try {
    const stored = sessionStorage.getItem(RPC_SESSION_KEY);
    if (stored) {
      cachedEndpoints = JSON.parse(stored);
      return cachedEndpoints!;
    }
  } catch {}

  try {
    const { data, error } = await supabase.functions.invoke('get-rpc-endpoints');
    if (error || !data) {
      console.warn('Failed to fetch RPC endpoints, using fallback');
      return FALLBACK_ENDPOINTS;
    }
    cachedEndpoints = data;
    try { sessionStorage.setItem(RPC_SESSION_KEY, JSON.stringify(data)); } catch {}
    return data;
  } catch (err) {
    console.warn('Error fetching RPC endpoints:', err);
    return FALLBACK_ENDPOINTS;
  }
}

/**
 * Every current owner from the chain index, in one short call. Null when it
 * can't be read in full; the caller then falls back to the transfer scan,
 * which only reaches back about two weeks and missed older owners.
 */
export async function getAllOwners(rpcUrl: string, contract: string, tokenId: number | string): Promise<string[] | null> {
  if (!/\.alchemy\.com\/v2\//.test(rpcUrl)) return null;
  const base = `${rpcUrl.replace('/v2/', '/nft/v3/')}/getOwnersForNFT?contractAddress=${contract}&tokenId=${tokenId}`;
  const owners: string[] = [];
  let pageKey = '';
  try {
    for (let page = 0; page < 5; page++) {
      const res = await fetch(pageKey ? `${base}&pageKey=${encodeURIComponent(pageKey)}` : base);
      if (!res.ok) return null;
      const body = await res.json() as { owners?: unknown; pageKey?: string | null };
      if (!Array.isArray(body.owners)) return null;
      owners.push(...body.owners.map(String));
      pageKey = body.pageKey || '';
      if (!pageKey) return owners;
    }
  } catch {
    // Offline or refused: use the scan.
  }
  return null;
}

/**
 * Get token holders: the full owner list (or, failing that, recent transfers),
 * then each address's current balance.
 */
export async function getTokenHolders(
  tokenId: number | string,
  chainId: number = 8453,
  /** Addresses known to hold or have held it (e.g. the creator). */
  known: (string | null | undefined)[] = [],
): Promise<TokenHolder[]> {
  const contractAddress = DEHUB_CONTRACTS[chainId];
  
  if (!contractAddress || contractAddress === ZERO_ADDRESS) {
    console.warn('Contract address not configured for chain:', chainId);
    return [];
  }
  
  const tokenIdBigInt = BigInt(tokenId);
  
  // Wrap in timeout to prevent hanging
  const timeoutPromise = new Promise<TokenHolder[]>((_, reject) =>
    setTimeout(() => reject(new Error('Query timeout')), QUERY_TIMEOUT_MS)
  );
  
  const fetchHolders = async (): Promise<TokenHolder[]> => {
    try {
      // Get RPC endpoints dynamically
      const endpoints = await getRpcEndpoints();
      const rpcUrl = chainId === 8453 ? endpoints.base : endpoints.bsc;
      
      console.log(`[TokenHolders] Using RPC: ${rpcUrl.includes('alchemy') ? 'Alchemy' : 'Public'} for chain ${chainId}`);
      
      // Create client with the appropriate RPC
      const { createChainClient, TRANSFER_SINGLE_ABI, TRANSFER_BATCH_ABI, encodeFunctionData, decodeFunctionResult } =
        await import('./token-holders-rpc');
      const client = createChainClient(chainId, rpcUrl);
      
      // A claim can settle between wallet reads. Use one block for the entire owner list.
      const currentBlock = await client.getBlockNumber({ cacheTime: 0 });
      const cached = getCachedHolders(tokenId, chainId, currentBlock);
      if (cached) return cached;

      // Market traders and the creator first: they need no log scan.
      const addresses = new Set<string>();
      const [participants, owners] = await Promise.all([
        knownParticipants(tokenId),
        getAllOwners(rpcUrl, contractAddress, tokenId),
      ]);
      for (const a of [...known, ...participants, ...(owners ?? [])]) {
        const addr = String(a || '').toLowerCase();
        if (/^0x[0-9a-f]{40}$/.test(addr) && addr !== ZERO_ADDRESS) addresses.add(addr);
      }

      // Recent TransferSingle events add anyone sent fractions outside the
      // market. Best effort: a node that refuses the range still leaves the
      // addresses above.
      let singleLogs: { args?: unknown }[] = [];
      let batchLogs: { args?: unknown }[] = [];
      if (!owners) try {
        const fromBlock = currentBlock > RECENT_BLOCKS ? currentBlock - RECENT_BLOCKS : 0n;
        [singleLogs, batchLogs] = await Promise.all([
          client.getLogs({ address: contractAddress, event: TRANSFER_SINGLE_ABI, fromBlock, toBlock: currentBlock }),
          client.getLogs({ address: contractAddress, event: TRANSFER_BATCH_ABI, fromBlock, toBlock: currentBlock })
            .catch(() => []),
        ]);
      } catch (err) {
        console.warn('[TokenHolders] transfer scan failed, using known addresses', err);
      }

      for (const log of batchLogs) {
        const args = (log.args ?? {}) as { ids?: readonly bigint[]; from?: string; to?: string };
        if (!args.ids?.includes(tokenIdBigInt)) continue;
        for (const addr of [args.from, args.to]) {
          if (addr && addr !== ZERO_ADDRESS) addresses.add(addr.toLowerCase());
        }
      }
      
      for (const log of singleLogs) {
        const args = (log.args ?? {}) as { id?: bigint; from?: string; to?: string };
        if (args.id !== tokenIdBigInt) continue;
        
        if (args.from && args.from !== ZERO_ADDRESS) {
          addresses.add(args.from.toLowerCase());
        }
        if (args.to && args.to !== ZERO_ADDRESS) {
          addresses.add(args.to.toLowerCase());
        }
      }
      
      console.log(`[TokenHolders] Found ${addresses.size} unique addresses for token ${tokenId}`);
      
      if (addresses.size === 0) {
        return [];
      }
      
      // Query current balanceOf for each discovered address
      const holders: TokenHolder[] = [];
      
      // Batch the balance queries (max 10 concurrent)
      const addressArray = Array.from(addresses);
      const batchSize = 10;
      
      for (let i = 0; i < addressArray.length; i += batchSize) {
        const batch = addressArray.slice(i, i + batchSize);
        const balancePromises = batch.map(async (addr) => {
          try {
            const callData = encodeFunctionData({
              abi: BALANCE_OF_ABI,
              functionName: 'balanceOf',
              args: [addr as Address, tokenIdBigInt],
            });
            
            const result = await client.call({
              to: contractAddress,
              data: callData,
              blockNumber: currentBlock,
            });
            
            if (!result.data) {
              return { addr, balance: 0n };
            }
            
            const balance = decodeFunctionResult({
              abi: BALANCE_OF_ABI,
              functionName: 'balanceOf',
              data: result.data as Hex,
            }) as bigint;
            
            return { addr, balance };
          } catch {
            return { addr, balance: 0n };
          }
        });
        
        const results = await Promise.all(balancePromises);
        
        for (const { addr, balance } of results) {
          if (balance > 0n) {
            const balanceNum = Number(balance);
            holders.push({
              address: addr,
              balance: balanceNum,
              percentage: Math.round((balanceNum / TOTAL_FRACTIONS) * 100),
            });
          }
        }
      }
      
      console.log(`[TokenHolders] Found ${holders.length} current holders for token ${tokenId}`);
      
      // Sort by balance descending
      holders.sort((a, b) => b.balance - a.balance);
      
      // Cache the results in localStorage
      setCachedHolders(tokenId, chainId, currentBlock, holders);
      
      return holders;
    } catch (error) {
      console.error('Error fetching token holders:', error);
      return [];
    }
  };
  
  try {
    return await Promise.race([fetchHolders(), timeoutPromise]);
  } catch (error) {
    console.warn('Token holders query failed or timed out:', error);
    return [];
  }
}

/**
 * A send of these fractions from `from` to `to` that already happened.
 *
 * Approving a claim or delivering a sale is two steps: the transfer on-chain,
 * then the server reading it back. When the second step fails (the node was
 * slow, the app closed) the fractions have moved but the trade still waits,
 * and pressing the button again tries to send fractions that are no longer
 * there. This finds the earlier send so it can be confirmed instead.
 * Newest first; null when there is none or the read fails.
 */
export async function findEarlierSend(
  tokenId: number | string,
  from: string,
  to: string,
  quantity: number,
  chainId: number = 8453,
  /** Only sends made after this moment (the trade's start), and never these hashes (other trades' deliveries). */
  opts: { after?: string | Date; exclude?: string[] } = {},
): Promise<string | null> {
  const contractAddress = DEHUB_CONTRACTS[chainId];
  if (!contractAddress) return null;
  try {
    const id = BigInt(tokenId);
    const endpoints = await getRpcEndpoints();
    const { createChainClient, TRANSFER_SINGLE_ABI, TRANSFER_BATCH_ABI } = await import('./token-holders-rpc');
    const client = createChainClient(chainId, chainId === 8453 ? endpoints.base : endpoints.bsc);
    const latest = await client.getBlockNumber();
    const fromBlock = latest > RECENT_BLOCKS ? latest - RECENT_BLOCKS : 0n;
    const args = { from: from as Address, to: to as Address };
    const [single, batch] = await Promise.all([
      client.getLogs({ address: contractAddress, event: TRANSFER_SINGLE_ABI, args, fromBlock, toBlock: 'latest' }),
      client.getLogs({ address: contractAddress, event: TRANSFER_BATCH_ABI, args, fromBlock, toBlock: 'latest' }),
    ]);
    const sends: { block: bigint; hash: string; moved: bigint }[] = [];
    for (const log of single) {
      if (log.args.id === id && log.transactionHash) {
        sends.push({ block: log.blockNumber ?? 0n, hash: log.transactionHash, moved: log.args.value ?? 0n });
      }
    }
    for (const log of batch) {
      const ids = log.args.ids ?? [];
      let moved = 0n;
      ids.forEach((each, i) => { if (each === id) moved += log.args.values?.[i] ?? 0n; });
      if (moved > 0n && log.transactionHash) {
        sends.push({ block: log.blockNumber ?? 0n, hash: log.transactionHash, moved });
      }
    }
    sends.sort((a, b) => (a.block > b.block ? -1 : a.block < b.block ? 1 : 0));
    const skip = new Set((opts.exclude ?? []).filter(Boolean).map((h) => h.toLowerCase()));
    const afterMs = opts.after ? new Date(opts.after).getTime() - 120_000 : null;
    for (const send of sends) {
      if (send.moved < BigInt(quantity) || skip.has(send.hash.toLowerCase())) continue;
      if (afterMs !== null) {
        const block = await client.getBlock({ blockNumber: send.block });
        if (Number(block.timestamp) * 1000 < afterMs) return null; // newest first: everything older is too old
      }
      return send.hash;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * How many fractions of one token does one wallet hold?
 *
 * getTokenHolders answers "who holds this" by scanning 500k blocks of transfer
 * events and then batching a balanceOf per address it finds — 15 seconds in the
 * bad case, and it caches for five minutes because of it. Every selling surface
 * only needs one number for one wallet, which is a single eth_call, so this
 * exists rather than making the sell drawer wait on a log sweep or trust a
 * five-minute-old cache to cap what someone is allowed to list.
 *
 * Returns null when the read fails, which callers must treat as "unknown" —
 * a failed balance read is not a zero balance.
 */
export async function getFractionBalance(
  address: string | null | undefined,
  tokenId: number | string | null | undefined,
  chainId: number = 8453,
): Promise<number | null> {
  const contractAddress = DEHUB_CONTRACTS[chainId];
  if (!address || tokenId === null || tokenId === undefined || !contractAddress) return null;

  try {
    const endpoints = await getRpcEndpoints();
    const { createChainClient, encodeFunctionData, decodeFunctionResult } = await import('./token-holders-rpc');
    const client = createChainClient(chainId, chainId === 8453 ? endpoints.base : endpoints.bsc);

    const result = await client.call({
      to: contractAddress,
      data: encodeFunctionData({
        abi: BALANCE_OF_ABI,
        functionName: 'balanceOf',
        args: [address as Address, BigInt(tokenId)],
      }),
    });
    if (!result.data) return null;

    return Number(
      decodeFunctionResult({
        abi: BALANCE_OF_ABI,
        functionName: 'balanceOf',
        data: result.data as Hex,
      }) as bigint,
    );
  } catch (error) {
    console.warn('[TokenHolders] balance read failed', error);
    return null;
  }
}

const BALANCE_OF_BATCH_ABI = [{
  name: 'balanceOfBatch',
  type: 'function',
  stateMutability: 'view',
  inputs: [
    { type: 'address[]', name: 'accounts' },
    { type: 'uint256[]', name: 'ids' }
  ],
  outputs: [{ type: 'uint256[]', name: '' }]
}] as const;

/**
 * One wallet's balance of many token ids on one chain, in a single eth_call
 * per 100 ids (ERC-1155 balanceOfBatch) instead of one call per id. Returns
 * null when the read fails, so callers can tell an outage from "holds none".
 */
export async function getFractionBalances(
  address: string,
  tokenIds: string[],
  chainId: number = 8453,
): Promise<Map<string, number> | null> {
  const contractAddress = DEHUB_CONTRACTS[chainId];
  if (!address || !contractAddress) return null;
  const out = new Map<string, number>();
  if (tokenIds.length === 0) return out;

  try {
    const endpoints = await getRpcEndpoints();
    const { createChainClient, encodeFunctionData, decodeFunctionResult } = await import('./token-holders-rpc');
    const client = createChainClient(chainId, chainId === 8453 ? endpoints.base : endpoints.bsc);
    const CHUNK = 100;
    for (let i = 0; i < tokenIds.length; i += CHUNK) {
      const ids = tokenIds.slice(i, i + CHUNK);
      const result = await client.call({
        to: contractAddress,
        data: encodeFunctionData({
          abi: BALANCE_OF_BATCH_ABI,
          functionName: 'balanceOfBatch',
          args: [ids.map(() => address as Address), ids.map((id) => BigInt(id))],
        }),
      });
      if (!result.data) return null;
      const balances = decodeFunctionResult({
        abi: BALANCE_OF_BATCH_ABI,
        functionName: 'balanceOfBatch',
        data: result.data as Hex,
      }) as readonly bigint[];
      ids.forEach((id, k) => out.set(id, Number(balances[k] ?? 0n)));
    }
    return out;
  } catch (error) {
    console.warn('[TokenHolders] batch balance read failed', error);
    return null;
  }
}

/**
 * Truncate address for display
 */
export function truncateAddress(address: string): string {
  if (!address || address.length < 10) return address || _translateCopy("copy.b764cdc0eab7", { defaultValue: "Unknown" });
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}
