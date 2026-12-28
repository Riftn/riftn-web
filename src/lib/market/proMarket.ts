import { tokensWord } from '@/lib/token-label';
/**
 * Pro NFT market (riftn.com/nftmarket): the trader desk.
 *
 * Rankings, the live tape, a collection's cheapest listings, its offer book
 * and the sweep (buy the cheapest N at once). OpenSea collections come
 * through /api/market/discover; Riftn Posts come from Riftn's own Seaport
 * book, so a Riftn sweep is one transaction.
 */
import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatUnits } from 'ethers';
import { apiCall } from '@/lib/api/dehub/core';
import {
  buyOpenSea,
  fetchCollections,
  fetchOrders,
  fetchShowcase,
  fillListings,
  listingPostTokenId,
  type MarketOrder,
  type OpenSeaListing,
} from '@/lib/market/market';
import { quote } from '@/lib/market/useMarketBook';
import { isDhbSymbol } from '@/lib/market/dhb-symbols';
import type { MarketActivityEvent } from '@/hooks/use-market-activity';
import { pollLoaded } from '@/lib/poll-loaded';

export type ProBoard = 'trending' | 'volume' | 'gainers' | 'losers' | 'floor' | 'saved';
export type ProPeriod = '1h' | '24h' | '7d' | '30d';
export type ProChain = '' | 'ethereum' | 'base';

/** One collection row in the rankings. */
export interface Ranked {
  slug?: string;
  name: string;
  image: string | null;
  chain?: string;
  verified?: boolean;
  floor?: number | null;
  unit?: string;
  change?: number | null;
  volume?: number | null;
  volumeUnit?: string;
  sales?: number | null;
  owners?: number | null;
  spark?: number[];
  offer?: number | null;
  offerUnit?: string;
  /** Search results can be single NFTs; they open their collection. */
  tokenId?: string;
}

/** One NFT for sale (or not) in a collection grid. */
export interface Lot {
  key: string;
  name: string;
  image: string | null;
  contract: string;
  tokenId: string;
  chainId: number;
  /** null: not for sale (shown after the listed ones, open to offers). */
  price: number | null;
  unit: string;
  rarity?: number | null;
  postTokenId?: string;
  buy: { kind: 'opensea'; listing: OpenSeaListing } | { kind: 'riftn'; order: MarketOrder } | null;
}

export interface OfferLevel { price: number; quantity: number; makers: number }
export interface OfferBook { unit: string; top: number | null; levels: OfferLevel[]; count: number; pooled: number }

export const RIFTN = 'riftn';
export const OPENSEA_CHAIN_ID: Record<string, number> = { ethereum: 1, base: 8453 };

/** Prices read short and stay exact enough to trade on: 0.0748, 1.65, 179.3. */
export function priceText(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1000) return v.toLocaleString(undefined, { maximumFractionDigits: 0 });
  if (a >= 100) return v.toLocaleString(undefined, { maximumFractionDigits: 1 });
  if (a >= 1) return v.toLocaleString(undefined, { maximumFractionDigits: 3 });
  return v.toLocaleString(undefined, { maximumSignificantDigits: 3 });
}
export const unitText = (u?: string | null) => (!u ? '' : isDhbSymbol(u) ? tokensWord() : u);
export const changeText = (v?: number | null) => (v == null || !Number.isFinite(v) ? '—' : `${v > 0 ? '+' : ''}${Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1)}%`);
/** Green for up, red for down, neither for a price that did not move. */
export const moveOf = (v?: number | null): 'up' | 'down' | 'muted2' => (v == null || Math.abs(v) < 0.05 ? 'muted2' : v > 0 ? 'up' : 'down');

/**
 * The cheapest `n` buyable lots, in one chain and one coin (one wallet
 * payment), at or under `maxEach` when set.
 */
export function pickSweep(lots: Lot[], n: number, maxEach?: number | null): Lot[] {
  const buyable = lots.filter((l) => l.buy && l.price != null && l.price > 0).sort((a, b) => a.price! - b.price!);
  const first = buyable[0];
  if (!first || n <= 0) return [];
  return buyable
    .filter((l) => l.chainId === first.chainId && l.unit === first.unit && l.buy!.kind === first.buy!.kind)
    .filter((l) => maxEach == null || l.price! <= maxEach)
    .slice(0, n);
}

/** Listings per price band from the floor up: "how thin is the floor". */
export function depth(lots: Lot[], bands = 10): Array<{ from: number; count: number }> {
  const prices = lots.map((l) => l.price).filter((p): p is number => p != null && p > 0).sort((a, b) => a - b);
  if (!prices.length) return [];
  const lo = prices[0];
  const hi = prices[Math.min(prices.length - 1, Math.floor(prices.length * 0.9))];
  if (hi <= lo) return [{ from: lo, count: prices.length }];
  const step = (hi - lo) / bands;
  const out = Array.from({ length: bands }, (_, i) => ({ from: lo + i * step, count: 0 }));
  for (const p of prices) out[Math.min(bands - 1, Math.floor((p - lo) / step))].count++;
  return out;
}

/** Riftn's own offers grouped by price, best first. */
export function riftnOfferBook(orders: MarketOrder[]): OfferBook {
  const rows = orders
    .filter((o) => o.kind === 'offer' && o.status === 'active')
    .map((o) => ({ price: Number(formatUnits(BigInt(o.price), o.currencyDecimals)), unit: unitText(o.currencySymbol), quantity: Math.max(1, Number(o.amount) || 1) }))
    .filter((r) => r.price > 0);
  const unit = rows[0]?.unit ?? '';
  const levels: OfferLevel[] = [];
  for (const r of rows.filter((x) => x.unit === unit).sort((a, b) => b.price - a.price)) {
    const last = levels[levels.length - 1];
    if (last && last.price === r.price) { last.quantity += r.quantity; last.makers++; }
    else levels.push({ price: r.price, quantity: r.quantity, makers: 1 });
  }
  return {
    unit,
    top: levels[0]?.price ?? null,
    levels: levels.slice(0, 12),
    count: levels.reduce((s, l) => s + l.quantity, 0),
    pooled: levels.reduce((s, l) => s + l.price * l.quantity, 0),
  };
}

export function riftnLot(o: MarketOrder): Lot {
  return {
    key: `r:${o.orderHash}`,
    name: o.nftName?.trim() || `#${o.tokenId}`,
    image: o.nftImage,
    contract: o.contract,
    tokenId: o.tokenId,
    chainId: o.chainId,
    price: Number(formatUnits(quote(o), o.currencyDecimals)),
    unit: unitText(o.currencySymbol),
    postTokenId: listingPostTokenId(o),
    buy: { kind: 'riftn', order: o },
  };
}

type OsLot = { slug: string; chain: string; contract: string; tokenId: string; name: string; image: string | null; rarity?: number | null; price: number; unit: string; listing: OpenSeaListing | null };
export function openSeaLot(r: OsLot): Lot {
  return {
    key: `o:${r.contract}:${r.tokenId}`,
    name: r.name,
    image: r.image,
    contract: r.contract,
    tokenId: r.tokenId,
    chainId: OPENSEA_CHAIN_ID[r.chain] ?? 0,
    price: r.price,
    unit: unitText(r.unit),
    rarity: r.rarity,
    buy: r.listing ? { kind: 'opensea', listing: r.listing } : null,
  };
}

const discover = <T,>(params: Record<string, string>) => apiCall<T>('/api/market/discover', { params });

export function useRankings(board: ProBoard, period: ProPeriod, chain: ProChain, search: string, active: boolean) {
  const mode = search.length >= 2 ? 'search' : board;
  // Volume and sales boards have no hourly window upstream.
  const window = mode === 'volume' && period === '1h' ? '24h' : period;
  return useQuery({
    queryKey: ['nft-pro', 'rankings', mode, window, chain, search],
    queryFn: () => discover<{ rows: Ranked[] }>({ mode, period: window, chain, rich: '1', ...(mode === 'search' ? { search } : {}) }),
    enabled: active && mode !== 'saved',
    staleTime: 60_000,
    refetchInterval: pollLoaded(active ? 90_000 : false),
    refetchOnWindowFocus: false,
    // Typing keeps the last results. Another board or window is another list:
    // the old one stood there for seconds as if nothing had been picked.
    placeholderData: (prev, asked) => (mode === 'search' && asked?.queryKey[2] === 'search' ? prev : undefined),
  });
}

/** Riftn Posts, all chains together, as one ranking row. */
export function useRiftnRow(active: boolean) {
  const collections = useQuery({ queryKey: ['nft-pro', 'riftn-collections'], queryFn: () => fetchCollections({ limit: 12 }), enabled: active, staleTime: 60_000 });
  const showcase = useQuery({ queryKey: ['nft-pro', 'riftn-showcase-head'], queryFn: () => fetchShowcase({ limit: 1 }), enabled: active, staleTime: 120_000 });
  return useMemo(() => {
    const dehub = (collections.data?.items ?? []).filter((c) => c.isDehub);
    const per = showcase.data?.collections ?? [];
    const cheapest = dehub.filter((c) => c.floor).sort((a, b) => b.listed - a.listed)[0];
    return {
      loading: collections.isLoading || showcase.isLoading,
      floor: cheapest?.floor ? Number(formatUnits(BigInt(cheapest.floor.amount), cheapest.floor.decimals)) : null,
      unit: unitText(cheapest?.floor?.symbol),
      listed: dehub.reduce((s, c) => s + (c.listed || 0), 0),
      minted: per.reduce((s, c) => s + (c.minted || 0), 0),
      sales: dehub.reduce((s, c) => s + (c.sales || 0), 0),
      chains: [...new Set([...dehub.map((c) => c.chainId), ...per.map((c) => c.chainId)])].filter(Boolean),
      busiestChain: [...dehub].sort((a, b) => b.listed - a.listed)[0]?.chainId ?? per[0]?.chainId ?? 56,
    };
  }, [collections.data, collections.isLoading, showcase.data, showcase.isLoading]);
}

export interface Desk {
  lots: Lot[];
  loading: boolean;
  error: boolean;
  refetch: () => unknown;
  book: OfferBook | null;
  /** OpenSea collections: name and picture from the collection itself. */
  head: { name: string; image: string | null; verified?: boolean } | null;
  stats: { floor: number | null; unit: string; volume: number | null; volumeUnit: string; sales: number | null; owners: number | null; change: number | null } | null;
}

/** A collection's grid, offers and header numbers. `slug` is an OpenSea slug or RIFTN. */
export function useDesk(slug: string, chainId: number, period: ProPeriod, viewer: string, active: boolean): Desk {
  const riftn = slug === RIFTN;
  const os = !riftn && !!slug;
  const listings = useQuery({
    queryKey: ['nft-pro', 'lots', slug, riftn ? chainId : 0],
    queryFn: async (): Promise<Lot[]> => {
      if (!riftn) return (await discover<{ rows: OsLot[] }>({ mode: 'listings', slug })).rows.map(openSeaLot);
      const [listed, minted] = await Promise.all([
        fetchOrders({ kind: 'listing', dehub: 'true', chainId, sort: 'price_asc', limit: 60 }),
        fetchShowcase({ chainId, limit: 30 }).catch(() => ({ items: [] as { chainId: number; contract: string; tokenId: string; name: string; image: string | null }[] })),
      ]);
      const forSale = listed.items.filter((o) => (o.items?.length ?? 1) === 1).map(riftnLot);
      const seen = new Set(forSale.map((l) => `${l.contract}:${l.tokenId}`));
      const rest: Lot[] = minted.items
        .filter((n) => !seen.has(`${n.contract}:${n.tokenId}`))
        .map((n) => ({ key: `m:${n.contract}:${n.tokenId}`, name: n.name?.trim() || `#${n.tokenId}`, image: n.image, contract: n.contract, tokenId: n.tokenId, chainId: n.chainId, price: null, unit: '', postTokenId: n.tokenId, buy: null }));
      return [...forSale, ...rest];
    },
    enabled: active && !!slug,
    staleTime: 15_000,
    refetchInterval: pollLoaded(active ? 30_000 : false),
    refetchOnWindowFocus: false,
  });
  const offers = useQuery({
    queryKey: ['nft-pro', 'offers', slug, riftn ? chainId : 0],
    queryFn: async (): Promise<OfferBook> => riftn
      ? riftnOfferBook((await fetchOrders({ kind: 'offer', dehub: 'true', chainId, limit: 60 })).items)
      : (await discover<{ book: OfferBook }>({ mode: 'offers', slug })).book,
    enabled: active && !!slug,
    staleTime: 30_000,
    refetchInterval: pollLoaded(active ? 45_000 : false),
    refetchOnWindowFocus: false,
  });
  const history = useQuery({
    queryKey: ['nft-pro', 'history', slug, period],
    queryFn: () => discover<{ collection: Ranked; chart?: { change: number | null } }>({ mode: 'history', slug, period }),
    enabled: active && os,
    staleTime: 120_000,
  });
  const lots = useMemo(() => (listings.data ?? []).filter((l) => !(l.buy?.kind === 'riftn' && l.buy.order.maker.toLowerCase() === viewer)), [listings.data, viewer]);
  const stats = useMemo(() => {
    if (os) {
      const c = history.data?.collection;
      if (!c) return null;
      return { floor: c.floor ?? null, unit: unitText(c.unit), volume: c.volume ?? null, volumeUnit: unitText(c.volumeUnit), sales: c.sales ?? null, owners: c.owners ?? null, change: history.data?.chart?.change ?? null };
    }
    const listed = lots.filter((l) => l.price != null);
    return listed.length || lots.length
      ? { floor: listed[0]?.price ?? null, unit: listed[0]?.unit ?? '', volume: null, volumeUnit: '', sales: null, owners: null, change: null }
      : null;
  }, [os, history.data, lots]);
  const c = history.data?.collection;
  const head = c ? { name: c.name, image: c.image, verified: c.verified } : null;
  return { lots, loading: listings.isLoading, error: listings.isError, refetch: listings.refetch, book: offers.data ?? null, head, stats };
}

/** The live tape: Riftn's own market (sales, listings, offers, mints, shares). */
export type TapeKind = 'all' | 'sale' | 'listing' | 'offer' | 'mint';
export const tapeKindOf = (verb: MarketActivityEvent['verb']): TapeKind | null =>
  verb === 'bought' || verb === 'won' || verb === 'claimed' ? 'sale'
    : verb === 'listed' || verb === 'fractioned' || verb === 'auctioned' ? 'listing'
    : verb === 'offered' ? 'offer'
    : verb === 'minted' || verb === 'dropped' ? 'mint'
    : null;

export function useTape(active: boolean) {
  return useQuery({
    queryKey: ['nft-pro', 'tape'],
    queryFn: () => apiCall<{ items: MarketActivityEvent[] }>('/api/market/activity', { params: { limit: 40 } }),
    enabled: active,
    staleTime: 10_000,
    refetchInterval: pollLoaded(active ? 15_000 : false),
    refetchOnWindowFocus: false,
  });
}

/** Collections starred on this device (shared with the NFTs tab's watchlist). */
export function useWatchlist(viewer: string) {
  const key = 'riftn:collection-watch:1:' + (viewer || 'guest');
  const [rows, setRows] = useState<Ranked[]>([]);
  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(key) || '[]');
      setRows(Array.isArray(raw) ? raw.filter((x) => x && typeof x.slug === 'string') : []);
    } catch {
      setRows([]);
    }
  }, [key]);
  const has = (r: Ranked) => !!r.slug && rows.some((c) => c.slug === r.slug);
  const toggle = (r: Ranked) => {
    if (!r.slug) return;
    const { name, image, slug, chain, verified } = r;
    const next = has(r) ? rows.filter((c) => c.slug !== slug) : [{ name, image, slug, chain, verified }, ...rows];
    setRows(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* private mode: keep in memory */ }
  };
  return { rows, has, toggle };
}

/**
 * Buy the picked lots. Riftn listings go in one Seaport transaction; OpenSea
 * listings are bought one after another (OpenSea signs each fill). Stops at
 * the first refusal and reports how many went through.
 */
export async function buyLots(lots: Lot[], buyer: string, onStep?: (done: number, total: number) => void): Promise<number> {
  if (!lots.length) return 0;
  if (lots.every((l) => l.buy?.kind === 'riftn')) {
    let confirmed = 0;
    await fillListings(lots.map((l) => (l.buy as { kind: 'riftn'; order: MarketOrder }).order), buyer, (n) => { confirmed = n; });
    onStep?.(confirmed, lots.length);
    return confirmed;
  }
  let done = 0;
  for (const l of lots) {
    if (l.buy?.kind !== 'opensea') continue;
    onStep?.(done, lots.length);
    try {
      await buyOpenSea(l.buy.listing, buyer);
      done++;
    } catch (e) {
      if (done === 0) throw e;
      break;
    }
  }
  onStep?.(done, lots.length);
  return done;
}
