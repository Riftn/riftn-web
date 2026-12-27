/**
 * Activity feed
 * =============
 * The market's activity, and every payment, as a social feed: who did it (avatar, name, badge),
 * what they did, the item and its picture, the amount and when.
 *
 * Every row is the same fixed height, and the loading rows are drawn at that
 * height too, so nothing moves when the data lands.
 */
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { BadgedName } from '@/components/app/BadgedName';
import { FractionThumb } from './FractionThumb';
import { NftArt } from '@/components/app/nft-market/NftCard';
import coinArt from '@/assets/dehub-coin.png';
import { buildAvatarUrl, deviceWidth } from '@/lib/media-url';
import { profilePath } from '@/lib/profile-path';
import { truncateAddress } from '@/lib/api/token-holders';
import { ppvTokenLabel } from '@/lib/token-label';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';
import type { MarketActivityEvent, MarketActivityItem, MarketActivityPerson } from '@/hooks/use-market-activity';
import { personName } from '@/lib/person-name';

export interface ActivityNftTarget {
  chainId: number;
  contract: string;
  tokenId: string;
}

/** Row height in px: avatar + two text lines + the item picture. */
const ACTIVITY_ROW_H = 80;

const nameOf = (p: MarketActivityPerson) => personName(p, truncateAddress(p.address));
const handleOf = (p: MarketActivityPerson) => p.username || p.address;

function ago(iso: string, t: TFunction): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return t('fractions.justNow');
  if (mins < 60) return t('fractions.minutesAgo', { count: mins });
  const hours = Math.floor(mins / 60);
  if (hours < 24) return t('fractions.hoursAgo', { count: hours });
  return t('fractions.daysAgo', { count: Math.floor(hours / 24) });
}

/** Money keeps its exact number (no 1.2K); only trailing noise is trimmed. */
const money = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: n >= 100 ? 0 : n >= 1 ? 2 : 4 });

const VERB_KEY: Record<MarketActivityEvent['verb'], { key: string; en: string }> = {
  bought: { key: 'fractions.feed.bought', en: 'bought' },
  claimed: { key: 'fractions.feed.claimed', en: 'claimed free fractions of' },
  listed: { key: 'fractions.feed.listed', en: 'listed' },
  fractioned: { key: 'fractions.feed.fractioned', en: 'fractioned' },
  offered: { key: 'fractions.feed.offered', en: 'made an offer on' },
  sent: { key: 'fractions.feed.sent', en: 'sent fractions of' },
  swapped: { key: 'fractions.feed.swapped', en: 'swapped' },
  auctioned: { key: 'fractions.feed.auctioned', en: 'started an auction for' },
  won: { key: 'fractions.feed.won', en: 'won the auction for' },
  dropped: { key: 'fractions.feed.dropped', en: 'dropped' },
  minted: { key: 'fractions.feed.minted', en: 'minted' },
  tipped: { key: 'fractions.feed.tipped', en: 'tipped' },
  sentTokens: { key: 'fractions.feed.sentTokens', en: 'sent tokens to' },
  unlocked: { key: 'fractions.feed.unlocked', en: 'unlocked' },
  staked: { key: 'fractions.feed.staked', en: 'staked tokens' },
  unstaked: { key: 'fractions.feed.unstaked', en: 'unstaked tokens' },
  earnedBounty: { key: 'fractions.feed.earnedBounty', en: 'earned a bounty on' },
  boughtUsername: { key: 'fractions.feed.boughtUsername', en: 'bought the username' },
  boughtAccount: { key: 'fractions.feed.boughtAccount', en: 'bought the account' },
};

/** Payments where the other person comes straight after the verb ("tipped @ana"). */
const PERSON_FIRST = new Set<MarketActivityEvent['verb']>(['tipped', 'sentTokens']);
/** Verbs that read "... on <post>" when the payment was for a post. */
const ON_POST = new Set<MarketActivityEvent['verb']>(['tipped', 'staked']);

/** Payments without a post or name have no item to show in the sentence. */
const hasItem = (e: MarketActivityEvent) => e.market !== 'wallet' || !!(e.item.postId || e.item.name);

function verbText(e: MarketActivityEvent, t: TFunction) {
  if (e.verb === 'listed' && e.market === 'fractions') return t('fractions.feed.listedFractions', { defaultValue: 'listed fractions of' });
  const v = VERB_KEY[e.verb];
  return t(v.key, { defaultValue: v.en });
}

/** Word before the other person: "from @seller", "to @friend", "with @friend". */
function otherPrep(e: MarketActivityEvent, t: TFunction): string | null {
  if (!e.other) return null;
  if (e.verb === 'bought' || e.verb === 'claimed' || e.verb === 'won') return t('fractions.feed.from', { defaultValue: 'from' });
  if (e.verb === 'sent') return t('fractions.feed.to', { defaultValue: 'to' });
  if (e.verb === 'boughtUsername' || e.verb === 'boughtAccount') return t('fractions.feed.from', { defaultValue: 'from' });
  if (e.verb === 'swapped') return t('fractions.feed.with', { defaultValue: 'with' });
  return null;
}

function itemTitle(item: MarketActivityItem, t: TFunction) {
  return item.name?.trim() || (item.postId ? t('fractions.postNumber', { id: item.postId }) : `#${item.tokenId ?? ''}`);
}

function Avatar({ person }: { person: MarketActivityPerson }) {
  const src = buildAvatarUrl(person.address, person.avatarImageUrl, deviceWidth(40));
  const name = nameOf(person);
  return src ? (
    <img src={src} alt="" loading="lazy" className="h-10 w-10 shrink-0 rounded-lg bg-white/5 object-cover" />
  ) : (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10 text-sm font-semibold text-white">
      {name.replace(/^0x/i, '').charAt(0).toUpperCase() || '?'}
    </span>
  );
}

function ItemArt({ item }: { item: MarketActivityItem }) {
  if (!item.postId && !item.image) return <img src={coinArt} alt="" className="h-full w-full object-contain p-2.5" />;
  if (item.postId) return <FractionThumb tokenId={item.postId} imageUrl={item.image} title={item.name} width={120} className="h-full w-full" />;
  return <NftArt width={deviceWidth(56)} src={item.image} alt={item.name || ''} className="h-full w-full object-cover" />;
}

export function ActivityRow({
  event: e,
  onOpenNft,
}: {
  event: MarketActivityEvent;
  onOpenNft?: (n: ActivityNftTarget) => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const open = (item: MarketActivityItem) => {
    if (e.market === 'nft' && item.chainId && item.contract && item.tokenId && onOpenNft) {
      onOpenNft({ chainId: item.chainId, contract: item.contract, tokenId: item.tokenId });
    } else if (item.postId) {
      navigate(e.market === 'wallet' ? `/app/post/${item.postId}` : `/app/post/${item.postId}/info`);
    } else if (e.market === 'wallet') {
      // A bought name now belongs to the buyer; a send or tip goes to the other person.
      const sale = e.verb === 'boughtUsername' || e.verb === 'boughtAccount';
      navigate(profilePath(handleOf(sale ? e.actor : (e.other ?? e.actor))));
    }
  };
  const prep = otherPrep(e, t);
  const otherLink = e.other ? (
    <Link to={profilePath(handleOf(e.other))} className="font-semibold text-white [@media(hover:hover)]:hover:underline">
      {e.other.username ? `@${e.other.username}` : nameOf(e.other)}
    </Link>
  ) : null;
  const personFirst = PERSON_FIRST.has(e.verb);
  const showItem = hasItem(e);
  const meta: ReactNode[] = [<span key="t">{ago(e.at, t)}</span>];
  if (e.dropNumber) meta.push(<span key="d">{t('fractions.feed.dropNumber', { defaultValue: 'Drop #{{number}}', number: e.dropNumber })}</span>);
  if (e.quantity && (e.market === 'fractions' || e.quantity > 1)) {
    meta.push(
      <span key="q">
        {e.market === 'fractions'
          ? t('fractions.fractionCount', { count: e.quantity })
          : t('fractions.feed.copies', { count: e.quantity, defaultValue: '{{count}} copies' })}
      </span>,
    );
  }
  if (e.amount !== null) {
    meta.push(
      <span key="a" className="font-semibold text-white">
        {e.amount > 0 ? `${money(e.amount)} ${ppvTokenLabel(e.symbol || "DHB")}` : t('fractions.freeBadge')}
      </span>,
    );
  }

  return (
    <li data-activity-row className="flex items-center gap-3" style={{ height: ACTIVITY_ROW_H }}>
      <Link to={profilePath(handleOf(e.actor))} className="shrink-0 rounded-lg transition-transform active:scale-[0.97]" aria-label={nameOf(e.actor)}>
        <Avatar person={e.actor} />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-[13px] leading-[18px] text-white/70">
          <Link to={profilePath(handleOf(e.actor))} className="font-semibold text-white [@media(hover:hover)]:hover:underline">
            <BadgedName address={e.actor.address} badgeBalance={e.actor.badgeBalance} badgeLock={e.actor.badgeLock} username={e.actor.username} wrapperClassName="align-baseline" className="max-w-[160px]">
              {nameOf(e.actor)}
            </BadgedName>
          </Link>{' '}
          {verbText(e, t)}
          {personFirst && otherLink ? <>{' '}{otherLink}</> : null}
          {showItem ? (
            <>
              {' '}
              {e.commentId
                ? <>{t('fractions.feed.onComment', { defaultValue: 'for a comment on' })}{' '}</>
                : personFirst || ON_POST.has(e.verb) ? <>{t('fractions.feed.on', { defaultValue: 'on' })}{' '}</> : null}
              <button type="button" onClick={() => open(e.item)} className="text-start font-semibold text-white [@media(hover:hover)]:hover:underline">
                {itemTitle(e.item, t)}
              </button>
            </>
          ) : null}
          {e.item2 ? (
            <>
              {' '}{t('fractions.feed.for', { defaultValue: 'for' })}{' '}
              <button type="button" onClick={() => open(e.item2!)} className="text-start font-semibold text-white [@media(hover:hover)]:hover:underline">
                {itemTitle(e.item2, t)}
              </button>
            </>
          ) : null}
          {!personFirst && prep && otherLink ? (
            <>
              {' '}{prep}{' '}{otherLink}
            </>
          ) : null}
        </p>
        <p className="mt-0.5 flex min-w-0 items-center gap-1.5 truncate text-[12px] leading-4 text-white/55">
          {meta.flatMap((m, i) => (i ? [<span key={`s${i}`} aria-hidden="true">·</span>, m] : [m]))}
        </p>
      </div>
      <button
        type="button"
        onClick={() => open(e.item)}
        aria-label={itemTitle(e.item, t)}
        className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-white/5 transition-transform active:scale-[0.97]"
      >
        <ItemArt item={e.item} />
      </button>
    </li>
  );
}

/** Loading row: same height and parts as a real one. */
export function ActivityRowSkeleton({ invisible }: { invisible?: boolean }) {
  return (
    <li aria-hidden="true" data-activity-row="loading" className={cn('flex items-center gap-3', invisible && 'invisible')} style={{ height: ACTIVITY_ROW_H }}>
      <span className="h-10 w-10 shrink-0 animate-pulse rounded-lg bg-white/10" />
      <span className="flex min-w-0 flex-1 flex-col gap-2">
        <span className="h-3 w-4/5 animate-pulse rounded bg-white/10" />
        <span className="h-3 w-2/5 animate-pulse rounded bg-white/[0.07]" />
      </span>
      <span className="h-14 w-14 shrink-0 animate-pulse rounded-lg bg-white/10" />
    </li>
  );
}
