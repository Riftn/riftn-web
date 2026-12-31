/**
 * Creator row under the media on the phone post page: avatar (rounded 8),
 * name with the badge and verified mark, "@handle · N followers", and a
 * Follow button on the right that is never drawn on your own post.
 *
 * Follow state comes from the creator's profile plus the shared optimistic
 * override store, the same pair the live viewer uses, so this button and
 * every other Follow button for the same person always agree.
 */
import { useState, type ReactNode } from 'react';
import { followCountsHidden } from '@/lib/follow-counts';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/contexts/AuthContext';
import { useDeHubProfile } from '@/hooks/use-dehub-profile';
import { toggleFollowFor, useFollowOverrides } from '@/hooks/use-follow';
import { BadgedName } from '@/components/app/BadgedName';
import MoreHorizontal from "@/components/ui/cut-icons/more";

import { usePostStage } from './post-stage-context';
import { useCoAuthors } from '@/lib/co-author-store';
import { CoAuthorAvatarBadge, CoAuthorNames } from '@/components/app/cards/CoAuthorByline';
import { PostShopButton } from '@/components/app/cards/PostShopButton';
import { profilePath } from '@/lib/profile-path';

interface StageCreatorRowProps {
  name: string;
  avatar?: string;
  handle?: string;
  creatorId?: string;
  badgeBalance?: number;
  verified?: boolean;
  /** Extra controls between the name and Follow (PPV / gate badges). */
  trailing?: ReactNode;
  /** The post, so its co-authors show beside the creator. */
  tokenId?: string | number;
}

/** 1200 -> 1.2K, 3400000 -> 3.4M. */
function formatFollowers(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(Math.floor(n));
}

export function StageCreatorRow({ name, avatar, handle, creatorId, badgeBalance, verified, trailing, tokenId }: StageCreatorRowProps) {
  const { users: coAuthors } = useCoAuthors(tokenId);
  const { t } = useTranslation();
  const onOptions = usePostStage()?.openOptions;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { walletAddress, openLoginModal } = useAuth();
  const [avatarError, setAvatarError] = useState(false);
  const cleanHandle = handle?.replace('@', '');

  const { data: profile } = useDeHubProfile({
    userId: creatorId || undefined,
    address: walletAddress || undefined,
    enabled: !!creatorId,
  });
  const overrides = useFollowOverrides();
  const isFollowing = creatorId
    ? (overrides.get(creatorId.toLowerCase()) ?? profile?.isFollowing === true)
    : false;
  const isSelf = !!(walletAddress && creatorId && walletAddress.toLowerCase() === creatorId.toLowerCase());
  const followers = typeof profile?.followers === 'number' && (isSelf || !followCountsHidden(profile)) ? profile.followers : undefined;

  const openProfile = () => {
    if (cleanHandle) navigate(profilePath(cleanHandle));
    else if (creatorId) navigate(`/app/profile?id=${creatorId}`);
  };

  const onFollow = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!creatorId) return;
    if (!walletAddress) {
      openLoginModal();
      return;
    }
    void toggleFollowFor(queryClient, creatorId, isFollowing, { name });
  };

  return (
    <div data-stage-creator className="flex items-center gap-2.5">
      <button
        type="button"
        onClick={openProfile}
        disabled={!cleanHandle && !creatorId}
        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
      >
        <span className="relative flex shrink-0">
          {avatar && avatar.startsWith('http') && !avatarError ? (
            <img
              src={avatar}
              alt={name}
              data-stage-avatar
              className="h-10 w-10 shrink-0 rounded-avatar object-cover"
              onError={() => setAvatarError(true)}
            />
          ) : (
            <span data-stage-avatar data-stage-avatar-fallback className="flex h-10 w-10 shrink-0 items-center justify-center rounded-avatar text-sm font-bold">
              {(name || '?').charAt(0).toUpperCase()}
            </span>
          )}
          <CoAuthorAvatarBadge users={coAuthors} />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="flex min-w-0 items-center gap-1">
            <BadgedName
              address={creatorId}
              verified={verified}
              badgeBalance={badgeBalance}
              username={cleanHandle || name}
              className="truncate text-[15px] font-bold leading-tight"
              wrapperClassName="min-w-0"
            >
              <span data-stage-ink>{name}</span>
            </BadgedName>
            <CoAuthorNames users={coAuthors} nameClassName="text-[15px] leading-tight" />
          </span>
          <span data-stage-muted className="truncate text-[13px] leading-tight">
            {cleanHandle ? `@${cleanHandle}` : null}
            {cleanHandle && followers !== undefined ? ' · ' : null}
            {followers !== undefined
              ? t('postStage.followers', '{{value}} followers', { value: formatFollowers(followers) })
              : null}
          </span>
        </span>
      </button>
      {trailing}
      {!isSelf && creatorId && (
        <button
          type="button"
          onClick={onFollow}
          data-stage-follow={isFollowing ? 'following' : 'follow'}
          className="h-[34px] shrink-0 rounded-[10px] px-3 text-[13px] font-medium"
        >
          {isFollowing ? t('follow.following') : t('follow.follow')}
        </button>
      )}
      <PostShopButton tokenId={tokenId} data-stage-chip="" className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px]" iconClassName="h-5 w-5" />
      {onOptions && (
        <button
          type="button"
          data-stage-chip
          data-stage-options
          onClick={(event) => { event.stopPropagation(); onOptions(); }}
          aria-label={t('postOptions.options')}
          className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px]"
        >
          <MoreHorizontal className="h-5 w-5" />
        </button>
      )}
    </div>
  );
}
