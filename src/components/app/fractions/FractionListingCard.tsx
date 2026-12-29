import { tokenLabel } from '@/lib/token-label';
/**
 * Fraction Listing Card
 * =====================
 * One listing in the market grid.
 *
 * The post title, thumbnail and creator are read off the listing row, not
 * fetched. They were snapshotted when the listing was created precisely so a
 * grid of sixty cards is one Supabase query instead of sixty /api/feed calls —
 * the token id is the only field here that decides anything.
 */

import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { BadgedName } from '@/components/app/BadgedName';
import { usePersonLookup } from '@/hooks/use-person-name';
import { fractionPostNumber } from '@/lib/fraction-post-number';
import { buildAvatarUrl, deviceWidth } from '@/lib/media-url';
import { personHandle, personName, shortWallet } from '@/lib/person-name';

import { FractionThumb } from './FractionThumb';
import { useTokenPrices } from '@/hooks/use-token-prices';
import { SellerTrustBadge } from './SellerTrustBadge';
import { TOTAL_FRACTIONS, type FractionListing, type FractionSellerStats } from '@/hooks/use-fraction-marketplace';
import dehubCoin from '@/assets/dehub-coin.png';

interface FractionListingCardProps {
  listing: FractionListing;
  stats?: FractionSellerStats | null;
  isMine?: boolean;
  /** Another listing carries the same title, so this one says which post it is. */
  numbered?: boolean;
  onClick: () => void;
}

/** Who sells it, drawn the way a feed post draws its author. Keeps its height while the account loads. */
function Seller({ address }: { address: string }) {
  const person = usePersonLookup(address);
  if (person === undefined) return <div className="h-7" />;
  const src = buildAvatarUrl(address, person?.avatarImageUrl, deviceWidth(28));
  const name = person ? personName(person) : shortWallet(address);
  const handle = personHandle(person);
  return (
    <div className="flex h-7 min-w-0 items-center gap-2">
      {src ? (
        <img src={src} alt="" loading="lazy" className="h-7 w-7 shrink-0 rounded-md bg-white/5 object-cover" />
      ) : (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white/10 text-xs font-semibold text-white">
          {name.replace(/^0x/i, '').charAt(0).toUpperCase() || '?'}
        </span>
      )}
      <div className="min-w-0 flex-1 text-[11px] leading-[14px]">
        <BadgedName address={address} badgeBalance={person?.badgeBalance} username={person?.username} wrapperClassName="flex" className="font-semibold text-white">
          {name}
        </BadgedName>
        {handle && handle !== name ? <p className="truncate text-zinc-400">{handle}</p> : null}
      </div>
    </div>
  );
}

export const FractionListingCard = memo(function FractionListingCard({
  listing,
  stats,
  isMine,
  numbered,
  onClick,
}: FractionListingCardProps) {
  const { t } = useTranslation();
  const available = listing.quantity - listing.filled_quantity;
  const totalDhb = available * listing.price_per_fraction;
  const { data: prices } = useTokenPrices();
  const dhbUsd = prices?.DHB ?? 0;

  // Share of the whole upload this listing represents. It is the number that
  // makes a fraction price mean something — 50 of 1000 is 5% of the post.
  const sharePct = (available / TOTAL_FRACTIONS) * 100;
  const share = { pct: sharePct.toLocaleString(undefined, { maximumFractionDigits: 1 }) };
  const usd = totalDhb * dhbUsd;
  // Cents stop mattering, and stop fitting, from a thousand.
  const cents = usd >= 1000 ? 0 : 2;
  const free = Number(listing.price_per_fraction) === 0;
  const postNumber = numbered && fractionPostNumber(listing.post_title, listing.token_id);

  return (
    <button
      onClick={onClick}
      className="flex flex-col text-left rounded-xl border border-white/10 bg-white/5 backdrop-blur-sm overflow-hidden hover:border-white/20 transition-colors group"
    >
      <div className="aspect-square w-full bg-white/5 relative overflow-hidden">
        <FractionThumb
          tokenId={String(listing.token_id)}
          imageUrl={listing.post_image_url}
          title={listing.post_title}
          postType={listing.post_type}
          className="group-hover:scale-105 transition-transform duration-300"
        />
        {isMine && (
          <span data-on-media data-keep-dark className="absolute right-2 top-2 max-w-[calc(100%-16px)] [overflow-wrap:anywhere] text-center text-[10px] font-semibold bg-black/90 text-white px-1.5 py-0.5 rounded">
            {t('fractions.yours')}
          </span>
        )}
      </div>

      <div className="flex w-full min-w-0 flex-col p-3">
        <h3 className="flex min-w-0 items-baseline gap-1.5 text-sm font-medium text-white">
          <span className="truncate">{listing.post_title?.trim() || t('fractions.postNumber', { id: listing.token_id })}</span>
          {postNumber ? <span className="shrink-0 text-[11px] font-normal text-zinc-400">{postNumber}</span> : null}
        </h3>
        <p className="mt-1.5 flex min-w-0 items-center gap-1.5 text-[15px] font-semibold tabular-nums text-white">
          {free ? t('fractions.freeBadge') : (
            <>
              <img src={dehubCoin} alt={tokenLabel()} className="h-4 w-4 shrink-0" />
              {listing.price_per_fraction.toLocaleString(undefined, { maximumFractionDigits: 4 })}
              <span className="truncate text-xs font-normal text-zinc-400">{t('fractions.perFractionShort')}</span>
            </>
          )}
        </p>
        <p className="mt-1 text-xs tabular-nums text-zinc-400">
          {free ? t('fractions.pctOfPost', share) : t('fractions.pctForSale', { ...share, defaultValue: '{{pct}}% for sale' })}
          {!free && dhbUsd > 0 && ` · $${usd.toLocaleString(undefined, { minimumFractionDigits: cents, maximumFractionDigits: cents })}`}
        </p>
        <div className="mt-3">
          <Seller address={listing.seller_address} />
        </div>
        {/* A clean record is on the buy sheet; only a late one is worth a line here. */}
        {Number(stats?.overdue_trades || 0) > 0 ? <SellerTrustBadge stats={stats} compact className="mt-2" /> : null}
      </div>
    </button>
  );
});
