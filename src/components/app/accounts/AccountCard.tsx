import { tokenLabel } from '@/lib/token-label';
/**
 * Account Row
 * ===========
 * One account in the browse list, full width of the column.
 *
 * A row rather than a grid tile, for the same reason the username list is —
 * see UsernameCard. What differs is what earns the space: an account's worth
 * is its audience and its history, so followers, uploads and age get the
 * second line, and the seller's avatar leads because the account IS the seller's
 * public face.
 */

import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import dehubCoin from '@/assets/dehub-coin.png';
import { buildAvatarUrl } from '@/lib/media-url';
import { NameBadge } from '@/components/app/NameBadge';
import type { AccountListing } from '@/lib/api/dehub/account-market';

interface Props {
  listing: AccountListing;
  onClick: () => void;
  /** The viewer's own listing — shown, but never buyable. */
  isOwn?: boolean;
}

function handleClass(length: number): string {
  if (length <= 12) return 'text-base sm:text-2xl';
  if (length <= 20) return 'text-base max-[380px]:text-sm sm:text-xl';
  return 'text-sm sm:text-lg';
}

/**
 * "since 2021", off the account's creation date.
 *
 * Takes the translator rather than calling the hook: this is a plain helper,
 * not a component, and the buy drawer calls it too.
 */
export function accountSince(accountCreatedAt: string | null, t: TFunction): string | null {
  if (!accountCreatedAt) return null;
  const year = new Date(accountCreatedAt).getFullYear();
  return Number.isFinite(year) ? t('accounts.sinceYear', { year }) : null;
}

export function compactCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 ? 1 : 0)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n % 1_000 ? 1 : 0)}K`;
  return String(n);
}

export const AccountCard = memo(function AccountCard({ listing, onClick, isOwn }: Props) {
  const { t } = useTranslation();
  const avatar = buildAvatarUrl(listing.seller.address, listing.seller.avatarUrl);
  const facts = [
    isOwn && t('accounts.yours'),
    t('accounts.followersCount', { value: compactCount(listing.seller.followers) }),
    listing.seller.uploads > 0 && t('accounts.uploadsCount', { value: compactCount(listing.seller.uploads) }),
    accountSince(listing.seller.accountCreatedAt, t),
  ].filter(Boolean);

  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors [@media(hover:hover)]:hover:bg-white/[0.04]"
    >
      {/* The account's face. */}
      {avatar ? (
        <img src={avatar} alt="" className="w-12 h-12 rounded-avatar object-cover shrink-0" loading="lazy" />
      ) : (
        <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-avatar bg-white/10 text-lg font-semibold uppercase text-white">{listing.username.slice(0, 1)}</span>
      )}

      {/* Middle: the handle and what makes the account worth having. `min-w-0`
          so the flex child may actually shrink. */}
      <div className="min-w-0 flex-1">
        <p className={`font-bold text-white break-all leading-tight flex items-baseline gap-1.5 ${handleClass(listing.username.length)}`}>
          <span className="min-w-0 break-all">
            <span className="text-zinc-500">@</span>
            {listing.username}
          </span>
          <NameBadge address={listing.seller.address} badgeBalance={listing.seller.badgeBalance} />
        </p>

        <p className="mt-1 text-xs text-zinc-300">{facts.map((fact) => String(fact).replace(/ /g, '\u00a0')).join(' · ')}</p>

        {listing.description && (
          <p className="text-xs text-zinc-400 mt-1.5 line-clamp-1">{listing.description}</p>
        )}
      </div>

      {/* Right: the price, right-aligned so a column of rows lines up on the
          digits rather than on the end of each name. */}
      <div className="shrink-0 text-right">
        <p className="text-base sm:text-lg font-semibold text-white flex items-center justify-end gap-1.5 whitespace-nowrap">
          <img src={dehubCoin} alt={tokenLabel()} className="w-4 h-4 sm:w-5 sm:h-5" />
          {listing.priceDhb.toLocaleString()}
        </p>
        <p className="text-[11px] text-zinc-500 whitespace-nowrap">
          ≈ ${listing.priceUsd.toLocaleString(undefined, { maximumFractionDigits: 2 })}
        </p>
      </div>
    </button>
  );
});
