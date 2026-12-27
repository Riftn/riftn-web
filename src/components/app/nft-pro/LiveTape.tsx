/**
 * The live tape: Riftn's own market as it happens (sales, listings, offers,
 * mints), newest first, refreshed every 15 seconds.
 */
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { NftArt } from '@/components/app/nft-market/NftCard';
import { priceText, tapeKindOf, unitText, useTape, type TapeKind } from '@/lib/market/proMarket';
import type { MarketActivityEvent } from '@/hooks/use-market-activity';
import { PersonName } from '@/components/app/person/PersonName';
import { LoadFailed } from '@/components/app/LoadFailed';
import { deviceWidth } from '@/lib/media-url';
import { FadeRow } from '@/components/ui/fade-row';

function ago(iso: string, t: TFunction): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return t('fractions.justNow');
  if (mins < 60) return t('fractions.minutesAgo', { count: mins });
  const hours = Math.floor(mins / 60);
  if (hours < 24) return t('fractions.hoursAgo', { count: hours });
  return t('fractions.daysAgo', { count: Math.floor(hours / 24) });
}

const KIND_CLASS: Record<Exclude<TapeKind, 'all'>, string> = {
  sale: 'nft-pro-up',
  listing: 'nft-pro-ink',
  offer: 'nft-pro-accent',
  mint: 'nft-pro-muted',
};

export function LiveTape({ compact, active = true }: { compact?: boolean; active?: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [kind, setKind] = useState<TapeKind>('all');
  const tape = useTape(active);
  const kinds: Array<[TapeKind, string]> = [
    ['all', t('nftPro.tapeAll', { defaultValue: 'All' })],
    ['sale', t('nftPro.tapeSales', { defaultValue: 'Sales' })],
    ['listing', t('nftPro.tapeListings', { defaultValue: 'Listings' })],
    ['offer', t('nftPro.tapeOffers', { defaultValue: 'Offers' })],
    ['mint', t('nftPro.tapeMints', { defaultValue: 'Mints' })],
  ];
  const label: Record<Exclude<TapeKind, 'all'>, string> = {
    sale: t('nftPro.kindSale', { defaultValue: 'Sale' }),
    listing: t('nftPro.kindListing', { defaultValue: 'Listed' }),
    offer: t('nftPro.kindOffer', { defaultValue: 'Offer' }),
    mint: t('nftPro.kindMint', { defaultValue: 'Mint' }),
  };
  const rows = useMemo(
    () => (tape.data?.items ?? [])
      .map((e) => ({ e, k: tapeKindOf(e.verb) }))
      .filter((r): r is { e: MarketActivityEvent; k: Exclude<TapeKind, 'all'> } => r.k != null && (kind === 'all' || r.k === kind)),
    [tape.data, kind],
  );
  const open = (e: MarketActivityEvent) => {
    if (e.item.postId) navigate(`/app/post/${e.item.postId}/info`);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 px-3 pt-3">
        <span className="nft-pro-live-dot" aria-hidden />
        <h2 className="text-[13px] font-extrabold">{t('nftPro.liveTitle', { defaultValue: 'Live on Riftn' })}</h2>
      </div>
      <FadeRow className="flex gap-1.5 overflow-x-auto px-3 pb-2 pt-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {kinds.map(([id, name]) => (
          <button key={id} type="button" data-kit-chip data-size="sm" data-active={kind === id ? 'true' : undefined} onClick={() => setKind(id)}>
            {name}
          </button>
        ))}
      </FadeRow>
      <ol className={compact ? 'nft-pro-tape min-h-0 flex-1 overflow-y-auto' : 'nft-pro-tape'}>
        {rows.map(({ e, k }) => (
          <li key={e.id}>
            <button type="button" onClick={() => open(e)} className="nft-pro-row flex h-[52px] w-full items-center gap-2.5 px-3 text-left">
              <NftArt width={deviceWidth(32)} src={e.item.image} alt="" className="h-8 w-8 shrink-0 overflow-hidden rounded-[20%]" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-bold">{e.item.name?.trim() || (e.item.postId ? t('fractions.postNumber', { id: e.item.postId }) : `#${e.item.tokenId ?? ''}`)}</span>
                <span className="nft-pro-muted2 block truncate text-[11px] font-semibold">
                  <span className={KIND_CLASS[k]}>{label[k]}</span>
                  {' · '}
                  <PersonName handle address={e.actor.address} person={e.actor} />
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-[12.5px] font-extrabold tabular-nums">
                  {e.amount != null && e.amount > 0 ? `${priceText(e.amount)} ${unitText(e.symbol || 'DHB')}` : e.amount === 0 ? t('fractions.freeBadge') : ''}
                </span>
                <span className="nft-pro-muted2 block text-[11px] font-semibold">{ago(e.at, t)}</span>
              </span>
            </button>
          </li>
        ))}
        {tape.isLoading
          ? Array.from({ length: 8 }, (_, i) => (
            <li key={`s${i}`} aria-hidden className="nft-pro-row flex h-[52px] items-center gap-2.5 px-3">
              <span className="nft-pro-skel h-8 w-8 rounded-[20%]" />
              <span className="nft-pro-skel h-3 w-28 rounded" />
              <span className="nft-pro-skel ml-auto h-3 w-12 rounded" />
            </li>
          ))
          : null}
        {tape.isLoadingError ? <li><LoadFailed onRetry={tape.refetch} /></li> : null}
        {!tape.isLoading && !tape.isLoadingError && !rows.length ? (
          <li className="nft-pro-muted px-3 py-8 text-center text-[12.5px]">{t('nftPro.tapeEmpty', { defaultValue: 'Quiet right now.' })}</li>
        ) : null}
      </ol>
    </div>
  );
}
