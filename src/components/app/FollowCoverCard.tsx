import { useTranslation as _useCopy } from 'react-i18next';
import { personMenu } from '@/lib/item-menu';
/**
 * Follow Cover Card
 * =================
 * One suggested account as a mini profile: their cover banner, the avatar
 * sitting over its lower edge, name and badge, @handle, two lines of bio, why
 * they were suggested (people you know who follow them, or that they follow
 * you), their follower count and Follow, drawn into the card's bottom corner. A bare X in the
 * banner's top corner skips them: just the glyph, no chip behind it.
 *
 * Used by the feed's follow row and by Explore. All colour, radius and glass
 * comes from styles/follow-cards.css, keyed off the theme, so this file only
 * carries structure. Every theme gives each card its own bento; System,
 * System Light and the Minimals use a quiet fill and hairline, no glass.
 *
 * The banner is the one their profile shows: their own, or the same default
 * banner the profile page picks for them when they never set one.
 *
 * Someone who already follows you gets Follow back on the button rather than
 * a line of its own; the reason line only carries mutual friends.
 *
 * @module components/app/FollowCoverCard
 */

import { memo } from 'react';
import Check from "@/components/ui/cut-icons/check";
import X from "@/components/ui/cut-icons/close";
import { BadgedName } from '@/components/app/BadgedName';
import { LadderAvatar } from '@/components/app/LadderAvatar';
import { buildCoverUrl, deviceWidth } from '@/lib/media-url';
import { getDefaultBanner } from '@/components/app/profile/ProfileConstants';
import { formatCount } from '@/lib/feed-utils';
import type { SuggestedAccount } from '@/lib/api/dehub';
import '@/styles/follow-cards.css';
import { personName, personHandle } from '@/lib/person-name';

interface FollowCoverCardProps {
  user: SuggestedAccount;
  /** Following: the tap landed and the button says so. Leaving: the card folds away. */
  phase?: 'following' | 'leaving';
  onOpen: (user: SuggestedAccount) => void;
  onFollow: (user: SuggestedAccount) => void;
  /** Leave out to hide the skip X (e.g. search results). */
  onDismiss?: (user: SuggestedAccount) => void;
  /** Replaces the follower count in the foot, e.g. "joined 6h ago" on the new-members row. */
  meta?: string;
  /** Replaces "Following" on the button once followed, e.g. "Requested" for a private account. */
  followedLabel?: string;
}

export function suggestionName(user: SuggestedAccount) {
  return personName(user);
}

function FollowCoverCardInner({ user, phase, onOpen, onFollow, onDismiss, meta, followedLabel }: FollowCoverCardProps) {
  const followed = phase !== undefined;
  const { t: _copy } = _useCopy();
  const name = suggestionName(user);
  const avatarPath = user.avatarImageUrl || user.avatarUrl;
  const cover = user.coverImageUrl
    ? buildCoverUrl(user.address, user.coverImageUrl, deviceWidth(240))
    : getDefaultBanner(user.address);
  const followsYou = user.followsYou || user.reason === 'follows_you';
  const mutuals = (user.mutualConnections ?? []).slice(0, 2);
  const bio = user.aboutMe?.trim();

  let reason: string | null = null;
  if (mutuals.length) {
    const names = mutuals.map((m) => personName(m)).join(', ');
    reason = _copy('copy.fef6a1a97127', { defaultValue: 'Followed by {{value1}}', value1: names });
  }

  return (
    <article
      data-follow-card
      data-followed={followed || undefined}
      data-leaving={phase === 'leaving' || undefined}
      {...personMenu(user.username, user.address)}
      onClick={() => onOpen(user)}
      className="snap-start"
    >
      {/* The skip X lives inside the banner so it is inset from the banner's
          own corner in every theme (the flat themes pad the card, not it). */}
      <div data-fc-cover>
        <img src={cover} alt="" loading="lazy" decoding="async" />
      {onDismiss && (
      <button
        type="button"
        data-fc-dismiss
        aria-label={_copy('depin.dismiss', { defaultValue: 'Dismiss' })}
        onClick={(e) => {
          e.stopPropagation();
          onDismiss(user);
        }}
      >
        <X className="w-4 h-4" />
      </button>
      )}
      </div>

      <LadderAvatar
        data-fc-avatar
        address={user.address}
        avatar={avatarPath}
        name={name}
        size={56}
        className="w-14 h-14 rounded-2xl"
        fallbackClassName="text-lg font-semibold"
      />

      <div data-fc-body>
        <BadgedName
          address={user.address}
          badgeBalance={user.hideBadgeAndBalance ? 0 : user.badgeBalance}
          badgeLock={user.hideBadgeAndBalance ? null : user.badgeLock}
          username={user.username}
          className="truncate"
          wrapperClassName="max-w-full"
        >
          <span data-fc-name>{name}</span>
        </BadgedName>
        <span data-fc-handle>{personHandle(user)}</span>
        <p data-fc-bio data-empty={bio ? undefined : true}>
          {bio || _copy('copy.0c820caf16c0', { defaultValue: 'No bio yet' })}
        </p>
        {reason && (
        <div data-fc-reason>
          {mutuals.length > 0 && (
            <span data-fc-mutuals aria-hidden="true">
              {mutuals.map((m) => {
                return (
                  <LadderAvatar
                    key={m.address}
                    address={m.address}
                    avatar={m.avatarImageUrl}
                    name={m.displayName || m.username}
                    size={18}
                    className="text-[9px]"
                  />
                );
              })}
            </span>
          )}
          <span className="truncate">{reason}</span>
        </div>
        )}
        <div data-fc-foot>
          <span data-fc-count>
            {meta ?? _copy('accounts.followersCount', { defaultValue: '{{value}} followers', value: formatCount(user.followers ?? 0) })}
          </span>
          <button
            type="button"
            data-fc-follow
            data-discovery-follow
            disabled={followed}
            onClick={(e) => {
              e.stopPropagation();
              onFollow(user);
            }}
          >
            {followed ? (
              <>
                {/* Drawn inset in its box: pull it out so both sides of the pill match. */}
                <Check className="w-3.5 h-3.5 -ml-[1.2px]" />
                {followedLabel ?? _copy('copy.344b4271ca01', { defaultValue: 'Following' })}
              </>
            ) : followsYou ? (
              _copy('follow.followBack', { defaultValue: 'Follow back' })
            ) : (
              _copy('copy.641d1ef657bd', { defaultValue: 'Follow' })
            )}
          </button>
        </div>
      </div>
    </article>
  );
}

export const FollowCoverCard = memo(FollowCoverCardInner);

/**
 * A follow row before its people are known: the row's own header and cards,
 * blank, so it is exactly as tall in every theme and the posts under it do not
 * move when the people arrive.
 */
export function FollowCardPlaceholder() {
  return (
    <article data-follow-card aria-hidden="true" className="pointer-events-none">
      <div data-fc-cover />
      <div data-fc-avatar className="w-14 h-14 rounded-2xl" />
      <div data-fc-body>
        {/* Same nesting as BadgedName: its line is a touch taller than the name alone. */}
        <span className="inline-flex items-baseline">
          <span className="truncate"><span data-fc-name>&nbsp;</span></span>
          <span className="w-[1em] h-[1em]" />
        </span>
        <span data-fc-handle>&nbsp;</span>
        <p data-fc-bio>&nbsp;</p>
        <div data-fc-foot><span className="h-[30px]" /></div>
      </div>
    </article>
  );
}

export function FollowCardsPlaceholder() {
  return (
    <section data-follow-cards data-follow-surface="feed" aria-hidden="true" className="py-4 border-b border-zinc-800/50">
      <div data-fc-head><h2 data-fc-title>&nbsp;</h2></div>
      <div className="fc-rail flex overflow-hidden px-4 pb-2">
        {[0, 1, 2, 3].map(card => <FollowCardPlaceholder key={card} />)}
      </div>
    </section>
  );
}
