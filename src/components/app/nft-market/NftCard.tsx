import { CHAIN_DOT } from '@/lib/market/chain-dot';
import { TokenAmount } from '@/components/app/DhbAmount';
import { ppvTokenLabel } from '@/lib/token-label';
/**
 * One NFT tile in the market grid: the art, its name, and the price when it
 * is listed. Square art so a row of mixed collections lines up.
 */
import { useContext, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatUnits } from 'ethers';
import { AskTag } from '@/components/app/market/AskTag';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { CHAIN_LABEL } from '@/lib/market/market-data';
import { AuthContext } from '@/contexts/AuthContext';
import { getNFTInfo } from '@/lib/api/dehub/feed';
import { fractionImageFor } from '@/lib/fraction-thumb';
import { cdnImageSource, sizedImage } from '@/lib/media-url';
import { Check } from 'lucide-react';
import { NftMotion } from './NftMotion';

export function formatPrice(amount: string, decimals: number): string {
  const n = Number(formatUnits(BigInt(amount), decimals));
  if (n === 0) return '0';
  if (n >= 1000) return n.toLocaleString(undefined, { maximumFractionDigits: 0 });
  if (n >= 1) return n.toLocaleString(undefined, { maximumFractionDigits: 3 });
  return n.toLocaleString(undefined, { maximumSignificantDigits: 3 });
}

export function NftArt({ src, fallback, postTokenId, alt, className, width = 400 }: {
  src: string | null;
  fallback?: string | null;
  postTokenId?: string;
  alt: string;
  className?: string;
  /** Device px. A tile by default; anything larger or much smaller says so with `deviceWidth`. */
  width?: number;
}) {
  const walletAddress = useContext(AuthContext)?.walletAddress;
  const [failed, setFailed] = useState<string[]>([]);
  const canLoad = (url: string | null | undefined): url is string =>
    // A missing path joined onto a host ("…/undefined") is a broken picture, never art.
    !!url && !failed.includes(url) && !/\/(undefined|null)$/i.test(url);
  // The art as it was uploaded can be 5 MB, so the copy that fits comes first.
  const withOriginal = (url: string | null | undefined) => (url ? [sizedImage(url, width), url, cdnImageSource(url)] : []);
  const snapshot = [...withOriginal(src), ...withOriginal(fallback)].find(canLoad);
  const { data: postArtwork } = useQuery({
    queryKey: ['nft-listing-post-art', postTokenId, walletAddress],
    enabled: !!postTokenId && !snapshot,
    staleTime: 60 * 60_000,
    retry: false,
    queryFn: async () => {
      const post = await getNFTInfo(postTokenId!);
      return post.isHidden || String(post.tokenId) !== postTokenId ? '' : fractionImageFor(post);
    },
  });
  const current = snapshot ?? withOriginal(postArtwork).find(canLoad);
  if (!current) {
    return (
      <div className={`flex items-center justify-center bg-white/5 ${className ?? ''}`}>
        <ThemedIcon icon="nfts" alt="" className="h-1/3 w-1/3 object-contain opacity-60" />
      </div>
    );
  }
  return (
    <img
      key={current}
      src={current}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailed((urls) => [...urls, current])}
      className={`object-cover ${className ?? ''}`}
    />
  );
}

const BADGE = { background: 'rgba(0,0,0,0.62)', color: '#fff' } as const;

export function NftCard({
  name,
  collection,
  image,
  postTokenId,
  chainId,
  price,
  priceLabel,
  badge,
  ask,
  compact,
  selected,
  dimmed,
  menuRoom,
  bare,
  onClick,
}: {
  /** In the cart (bulk buy). */
  selected?: boolean;
  /** Cannot join the cart (other chain or currency, or your own). */
  dimmed?: boolean;
  /** Leaves space beside the text for a menu button laid over the card. */
  menuRoom?: boolean;
  /** Stands on a pane already: the picture and its words, no box of its own. */
  bare?: boolean;
  /** Art first, name and price on the image: the market grids. */
  compact?: boolean;
  name: string;
  collection?: string | null;
  image: string | null;
  postTokenId?: string;
  chainId: number;
  price?: { amount: string; decimals: number; symbol: string } | null;
  priceLabel?: string;
  badge?: ReactNode;
  /** Asking price on the art, when the card marks one of yours as for sale. */
  ask?: { amount: string; decimals: number; symbol: string } | null;
  onClick: () => void;
}) {
  // A minted post without words goes by its number.
  const label = name.trim() || (postTokenId ? `#${postTokenId}` : '');
  return (
    <button
      type="button"
      data-page-bento={bare ? undefined : ''}
      data-nft-card
      data-selected={selected ? 'true' : undefined}
      aria-pressed={selected === undefined ? undefined : selected}
      onClick={onClick}
      className={`${selected ? 'ring-2 ring-white ring-offset-2 ring-offset-black ' : ''}${dimmed ? 'opacity-40 ' : ''}group flex w-full min-w-0 flex-col text-left duration-300 active:scale-[0.98] ${bare ? 'transition-transform' : 'overflow-hidden rounded-xl bg-zinc-900 transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-[0_10px_30px_-12px_rgba(0,0,0,0.6)]'}`}
    >
      <div className={`relative aspect-square w-full overflow-hidden${bare ? ' rounded-xl' : ''}`}>
        <NftArt src={image} postTokenId={postTokenId} alt={label} className="h-full w-full transition-transform duration-500 group-hover:scale-[1.06]" />
        {postTokenId ? <NftMotion key={postTokenId} postTokenId={postTokenId} /> : null}
        {/* Inline colours: these sit on the art, so they must not follow the light themes' text remaps. */}
        <span
          aria-label={CHAIN_LABEL[chainId] ?? String(chainId)}
          title={CHAIN_LABEL[chainId] ?? String(chainId)}
          className="absolute left-1.5 top-1.5 h-2 w-2 rounded-full ring-2 ring-black/40"
          style={{ background: CHAIN_DOT[chainId] ?? '#fff' }}
        />
        {ask ? (
          <span className={`absolute left-5 top-1.5 flex ${badge ? 'right-10' : 'right-1.5'}`}>
            <AskTag amount={formatPrice(ask.amount, ask.decimals)} currency={ask.symbol} />
          </span>
        ) : null}
        {selected !== undefined ? (
          <span
            aria-hidden="true"
            className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full"
            style={selected ? { background: '#fff', color: '#000' } : { background: 'rgba(0,0,0,0.55)', boxShadow: 'inset 0 0 0 1.5px rgba(255,255,255,0.85)' }}
          >
            {selected && <Check className="h-3 w-3" strokeWidth={3.5} />}
          </span>
        ) : badge ? (
          <span className="absolute right-1.5 top-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold" style={BADGE}>{badge}</span>
        ) : null}
        {compact ? (
          <div
            className={`pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-0.5 pb-1.5 ps-2 pt-6 ${menuRoom ? 'pe-9' : 'pe-2'}`}
            style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.82), rgba(0,0,0,0))', color: '#fff' }}
          >
            {label ? <span className="truncate text-[11.5px] font-semibold leading-tight">{label}</span> : null}
            {price ? (
              <span className="truncate text-[11px] font-bold tabular-nums leading-tight" style={{ color: '#fff' }}>
                <TokenAmount amount={formatPrice(price.amount, price.decimals)} currency={price.symbol} />
              </span>
            ) : priceLabel ? (
              <span className="truncate text-[10.5px] leading-tight" style={{ color: 'rgba(255,255,255,0.7)' }}>{priceLabel}</span>
            ) : null}
          </div>
        ) : null}
      </div>
      {compact ? null : <div className={`flex min-w-0 flex-col gap-0.5 ${bare ? 'py-2' : 'p-2.5'}${menuRoom ? ' pr-9' : ''}`}>
        {collection ? <p className="truncate text-[11px] text-zinc-500">{collection}</p> : null}
        <p className="truncate text-[13.5px] font-semibold text-white">{label || '\u00A0'}</p>
        {price ? (
          <p className="mt-0.5 text-[13px] tabular-nums text-white">
            {priceLabel ? <span className="mr-1 text-[11px] text-zinc-500">{priceLabel}</span> : null}
            {formatPrice(price.amount, price.decimals)} <span className="text-zinc-400">{ppvTokenLabel(price.symbol)}</span>
          </p>
        ) : null}
      </div>}
    </button>
  );
}
