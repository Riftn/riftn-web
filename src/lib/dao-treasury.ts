/**
 * DAO treasury
 * ============
 * Contributions are made in Tokens from the in-app balance. The ones made on
 * chain before that still count, one for one, so the treasury is two readings
 * added together:
 *
 * - on chain: `balanceOf` per chain, and every ERC-20 `Transfer` into the
 *   treasury on Base and BNB, summed per sender;
 * - in-app: `/api/app-tokens/dao`, the same totals from the Tokens ledger.
 *
 * The vote snapshot (supabase/functions/dao-proposals) adds the same two.
 */

import { Interface } from 'ethers';
import { getDaoTokenContributions } from '@/lib/api/dehub/app-tokens';
import {
  CHAIN_CONFIGS,
  BASE_CHAIN_ID,
  BNB_CHAIN_ID,
  ETH_CHAIN_ID,
  initChainRpcUrls,
} from '@/lib/contracts/dhb-token';

/** Same address as the EVM line on /docs/donate. Change both or neither. */
export const DAO_TREASURY_ADDRESS = '0xb6FCACda06676B775188Dfc9c4D7C4AEb564d3c4';

export const DAO_CONTRIBUTION_CHAINS = [BASE_CHAIN_ID, BNB_CHAIN_ID] as const;
export const DAO_BALANCE_CHAINS = [BASE_CHAIN_ID, BNB_CHAIN_ID, ETH_CHAIN_ID] as const;

/** Stands where a chain id goes on a contribution made in Tokens. */
export const IN_APP_CHAIN_ID = 0;

const DHB_DECIMALS = 18;
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const erc20 = new Interface(['function balanceOf(address owner) view returns (uint256)']);

export interface DaoChainBalance {
  chainId: number;
  name: string;
  explorerUrl: string;
  amount: number;
  /** The chain did not answer, so 0 is not a balance. */
  failed?: boolean;
}

export interface DaoContribution {
  txHash: string;
  chainId: number;
  from: string;
  amount: number;
  timestamp: number;
  /** Set when one row stands for several contributions. */
  txCount?: number;
}

export interface DaoContributor {
  address: string;
  amount: number;
  /** Fraction of everything ever contributed, 0..1. */
  share: number;
  txCount: number;
  lastAt: number;
  chainIds: number[];
}

export interface DaoTreasurySnapshot {
  balances: DaoChainBalance[];
  totalBalance: number;
  totalContributed: number;
  contributors: DaoContributor[];
  recent: DaoContribution[];
  /** Some transfers could not be read, so a missing contributor means nothing. */
  partial: boolean;
  fetchedAt: number;
}

type RpcLog = {
  address?: string;
  transactionHash: string;
  logIndex: string;
  blockNumber: string;
  blockTimestamp?: string;
  topics: string[];
  data: string;
};

async function rpc<T>(url: string, method: string, params: unknown[]): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (!res.ok) throw new Error(`${method} ${res.status}`);
  const json = await res.json();
  if (json.error) throw new Error(json.error.message || `${method} failed`);
  return json.result as T;
}

function fromWei(hex: string): number {
  const value = BigInt(hex || '0x0');
  // Keep six decimals of precision; DHB balances fit in a double comfortably.
  return Number(value / BigInt(10 ** (DHB_DECIMALS - 6))) / 1e6;
}

function topicToAddress(topic: string): string {
  return ('0x' + topic.slice(-40)).toLowerCase();
}

async function readBalance(chainId: number): Promise<DaoChainBalance> {
  const cfg = CHAIN_CONFIGS[chainId as keyof typeof CHAIN_CONFIGS];
  const base = { chainId, name: cfg.name, explorerUrl: cfg.explorerUrl, amount: 0 };
  if (!cfg.dhbToken) return base;
  try {
    const data = erc20.encodeFunctionData('balanceOf', [DAO_TREASURY_ADDRESS]);
    const hex = await rpc<string>(cfg.rpcUrl, 'eth_call', [{ to: cfg.dhbToken, data }, 'latest']);
    return { ...base, amount: fromWei(hex) };
  } catch {
    return { ...base, failed: true };
  }
}

/**
 * Every DHB Transfer into the treasury on one chain. The archive RPC answers
 * the whole range in one call; a public node that caps the range gets a
 * chunked walk over the most recent stretch instead, so the page still shows
 * something rather than nothing.
 */
async function readIncoming(chainId: number, incomplete: () => void): Promise<DaoContribution[]> {
  const cfg = CHAIN_CONFIGS[chainId as keyof typeof CHAIN_CONFIGS];
  if (!cfg.dhbToken) return [];
  const filter = {
    address: cfg.dhbToken,
    topics: [TRANSFER_TOPIC, null, '0x000000000000000000000000' + DAO_TREASURY_ADDRESS.slice(2)],
  };

  const readAll = () => rpc<RpcLog[]>(cfg.rpcUrl, 'eth_getLogs', [{ ...filter, fromBlock: '0x0', toBlock: 'latest' }]);
  let logs: RpcLog[] = [];
  try {
    // One busy answer is asked again: the walk below misses everything older.
    logs = await readAll().catch(readAll);
  } catch {
    const latest = BigInt(await rpc<string>(cfg.rpcUrl, 'eth_blockNumber', []));
    const span = BigInt(9_000);
    const floor = latest > span * BigInt(120) ? latest - span * BigInt(120) : BigInt(0);
    let unread = 0;
    const chunks: Promise<RpcLog[]>[] = [];
    for (let from = floor; from <= latest; from += span + BigInt(1)) {
      const to = from + span > latest ? latest : from + span;
      chunks.push(
        rpc<RpcLog[]>(cfg.rpcUrl, 'eth_getLogs', [
          { ...filter, fromBlock: '0x' + from.toString(16), toBlock: '0x' + to.toString(16) },
        ]).catch(() => { unread += 1; return []; }),
      );
    }
    logs = (await Promise.all(chunks)).flat();
    if (unread === chunks.length) throw new Error('transfers unavailable');
    if (floor > BigInt(0) || unread > 0) incomplete();
  }

  // Alchemy stamps each log with its block time; anything else needs the block.
  const missing = [...new Set(logs.filter(l => !l.blockTimestamp).map(l => l.blockNumber))];
  const stamps: Record<string, number> = {};
  for (let i = 0; i < missing.length; i += 10) {
    await Promise.all(
      missing.slice(i, i + 10).map(async bn => {
        try {
          const block = await rpc<{ timestamp: string }>(cfg.rpcUrl, 'eth_getBlockByNumber', [bn, false]);
          stamps[bn] = parseInt(block.timestamp, 16);
        } catch {
          stamps[bn] = 0;
        }
      }),
    );
  }

  return logs
    .filter(l => l.topics?.length === 3)
    .map(l => ({
      txHash: l.transactionHash,
      chainId,
      from: topicToAddress(l.topics[1]),
      amount: fromWei(l.data),
      timestamp: l.blockTimestamp ? parseInt(l.blockTimestamp, 16) : stamps[l.blockNumber] || 0,
    }))
    .filter(c => c.amount > 0 && c.from !== DAO_TREASURY_ADDRESS);
}

/**
 * Contributions that left the app but never reached the treasury. Mobile
 * builds from 6 to 19 Sep 2026 carried a wrong treasury address, so a DAO
 * contribution made in the app in that window landed in that wallet instead.
 * The sender did everything right, so each verified transfer is credited as a
 * contribution here. Every entry is re-checked against its on-chain receipt:
 * it only counts if the DHB Transfer really went from `from` to the old
 * address, so a typo here can never mint a share.
 */
export const LEGACY_MOBILE_TREASURY_ADDRESS = '0x1759ceb6255dbebfe2c0c51edbcd29ad7efb9229';
export const MISROUTED_CONTRIBUTIONS: ReadonlyArray<{ chainId: number; txHash: string; from: string }> = [
  {
    chainId: BASE_CHAIN_ID,
    txHash: '0x4758f16df3be363c2e085a67f01ce4240ba13fb0db47d2fe0518485d67eff50f',
    from: '0xaec3da6834780dc14a32ffe09bfbeb4723d0ef49',
  },
];

async function readMisrouted(entry: (typeof MISROUTED_CONTRIBUTIONS)[number]): Promise<DaoContribution[]> {
  const cfg = CHAIN_CONFIGS[entry.chainId as keyof typeof CHAIN_CONFIGS];
  if (!cfg?.dhbToken) return [];
  const receipt = await rpc<{ status: string; blockNumber: string; logs: RpcLog[] } | null>(
    cfg.rpcUrl,
    'eth_getTransactionReceipt',
    [entry.txHash],
  );
  if (!receipt || receipt.status !== '0x1') return [];
  const log = receipt.logs.find(
    l =>
      l.topics?.length === 3 &&
      l.topics[0] === TRANSFER_TOPIC &&
      l.address?.toLowerCase() === cfg.dhbToken.toLowerCase() &&
      topicToAddress(l.topics[1]) === entry.from.toLowerCase() &&
      topicToAddress(l.topics[2]) === LEGACY_MOBILE_TREASURY_ADDRESS,
  );
  if (!log) return [];
  const block = await rpc<{ timestamp: string }>(cfg.rpcUrl, 'eth_getBlockByNumber', [receipt.blockNumber, false]);
  return [
    {
      txHash: entry.txHash,
      chainId: entry.chainId,
      from: entry.from.toLowerCase(),
      amount: fromWei(log.data),
      timestamp: parseInt(block.timestamp, 16),
    },
  ];
}

export function rankContributors(transfers: DaoContribution[]): DaoContributor[] {
  const byAddress = new Map<string, DaoContributor>();
  for (const t of transfers) {
    const row = byAddress.get(t.from) ?? {
      address: t.from,
      amount: 0,
      share: 0,
      txCount: 0,
      lastAt: 0,
      chainIds: [],
    };
    row.amount += t.amount;
    row.txCount += t.txCount ?? 1;
    row.lastAt = Math.max(row.lastAt, t.timestamp);
    if (!row.chainIds.includes(t.chainId)) row.chainIds.push(t.chainId);
    byAddress.set(t.from, row);
  }
  const total = [...byAddress.values()].reduce((sum, r) => sum + r.amount, 0);
  return [...byAddress.values()]
    .map(r => ({ ...r, share: total > 0 ? r.amount / total : 0 }))
    .sort((a, b) => b.amount - a.amount);
}

const seconds = (iso: string) => Math.floor(Date.parse(iso) / 1000) || 0;

async function readInApp(): Promise<{ balance: DaoChainBalance; people: DaoContribution[]; recent: DaoContribution[] }> {
  const dao = await getDaoTokenContributions();
  return {
    balance: { chainId: IN_APP_CHAIN_ID, name: 'Riftn', explorerUrl: '', amount: Number(dao.balance) },
    people: dao.contributors.map(c => ({
      txHash: '', chainId: IN_APP_CHAIN_ID, from: c.address, amount: Number(c.amount), timestamp: seconds(c.lastAt), txCount: c.count,
    })),
    recent: dao.recent.map(r => ({
      txHash: r.id, chainId: IN_APP_CHAIN_ID, from: r.from, amount: Number(r.amount), timestamp: seconds(r.at),
    })),
  };
}

export async function fetchDaoTreasury(): Promise<DaoTreasurySnapshot> {
  await initChainRpcUrls();
  let partial = false;
  const missed = (): DaoContribution[] => { partial = true; return []; };
  const [onChain, incoming, inApp] = await Promise.all([
    Promise.all(DAO_BALANCE_CHAINS.map(readBalance)),
    Promise.all([
      ...DAO_CONTRIBUTION_CHAINS.map(id => readIncoming(id, missed).catch(missed)),
      ...MISROUTED_CONTRIBUTIONS.map(e => readMisrouted(e).catch(missed)),
    ]),
    readInApp().catch(() => { partial = true; return null; }),
  ]);
  const balances = inApp ? [...onChain, inApp.balance] : onChain;
  if (onChain.every((b) => b.failed)) throw new Error('balance unavailable');
  const transfers = incoming.flat();
  const contributors = rankContributors([...transfers, ...(inApp?.people ?? [])]);
  return {
    balances,
    totalBalance: balances.reduce((sum, b) => sum + b.amount, 0),
    totalContributed: contributors.reduce((sum, c) => sum + c.amount, 0),
    contributors,
    recent: [...transfers, ...(inApp?.recent ?? [])].sort((a, b) => b.timestamp - a.timestamp).slice(0, 20),
    partial,
    fetchedAt: Date.now(),
  };
}

export function daoTxUrl(chainId: number, txHash: string): string {
  const cfg = CHAIN_CONFIGS[chainId as keyof typeof CHAIN_CONFIGS];
  return `${cfg?.explorerUrl || 'https://bscscan.com'}/tx/${txHash}`;
}

export function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}
