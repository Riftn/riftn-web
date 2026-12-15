import { useTranslation as _useCopy } from 'react-i18next';
/**
 * Profile Link Embed
 * ==================
 * A `dehub.io/<username>` link rendered as a profile card. Same row shape as
 * the community and store cards, so a message quoting a person and a message
 * quoting a shop look like siblings rather than two different features.
 */

import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle } from "lucide-react";
import UserRound from "@/components/ui/cut-icons/profile";

import { useContext, type ReactNode } from 'react';
import { getAccountByUsername } from '@/lib/api/dehub/users';
import { buildAvatarUrl, buildImageUrl } from '@/lib/media-url';
import { getPublicPlaylists, publicPlaylistPath } from '@/lib/api/dehub/bookmarks';
import { BadgeIcon } from '@/components/app/BadgeIcon';

import { formatCount as formatShortCount } from '@/lib/format-count';
import { profilePath } from '@/lib/profile-path';
import { followCountsHidden } from '@/lib/follow-counts';
import { AuthContext } from '@/contexts/AuthContext';
interface ProfileLinkEmbedProps {
  username: string;
  /** A copied playlist link cards as that playlist (name, cover, posts). */
  playlistId?: string;
  fallback?: ReactNode;
}

function formatCount(n: number): string {
  return formatShortCount(n);
}

export function ProfileLinkEmbed({ username, playlistId, fallback = null }: ProfileLinkEmbedProps) {
  const { t: _copy } = _useCopy();
  const navigate = useNavigate();
  // Optional: link cards also render outside the signed-in shell.
  const walletAddress = useContext(AuthContext)?.walletAddress;

  const { data: user, isLoading, isError } = useQuery({
    queryKey: ['profile-link-embed', username.toLowerCase()],
    queryFn: () => getAccountByUsername(username),
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
  });

  const playlistOwner = user?.address || user?.wallet_address || '';
  const { data: playlists, isLoading: playlistLoading } = useQuery({
    queryKey: ['profile-link-embed-playlists', playlistOwner.toLowerCase()],
    queryFn: () => getPublicPlaylists(playlistOwner),
    enabled: !!playlistId && !!playlistOwner,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
  });

  if (isLoading || (playlistId && playlistOwner && playlistLoading)) {
    return <div className="mt-2 h-16 rounded-xl theme-skeleton animate-pulse" />;
  }

  // The username half of the route table is a catch-all: anything that is not
  // a known route is tried as a handle. A link to a page we have since renamed
  // therefore arrives here looking like a person who does not exist, and the
  // reader is better served by the link than by a card claiming a stranger.
  const address = user?.address || user?.wallet_address || '';
  if (isError || !user || (!user.username && !address)) return <>{fallback}</>;

  const handle = (user.username || username).replace('@', '');
  const displayName = user.displayName || user.display_name || handle;
  const avatarUrl = buildAvatarUrl(address, user.avatarImageUrl || user.avatarUrl || user.avatar_url);
  const followers = typeof user.followers === 'number'
    ? user.followers
    : (user.follower_count ?? (Array.isArray(user.followers) ? user.followers.length : 0));
  const bio = user.bio || user.aboutMe || '';
  const isOwner = !!walletAddress && walletAddress.toLowerCase() === address.toLowerCase();
  const showCount = isOwner || !followCountsHidden(user as { customs?: Record<string, unknown> | null; followerCountVisible?: boolean });

  const playlist = playlistId ? playlists?.result?.find((p) => p.id === playlistId) : undefined;
  if (playlistId && !playlist) return <>{fallback}</>;
  if (playlist) {
    const cover = playlist.coverTokenId != null && playlist.coverImageUrl
      ? buildImageUrl(playlist.coverTokenId, playlist.coverImageUrl, 240)
      : avatarUrl;
    return (
      <button
        onClick={(e) => {
          e.stopPropagation();
          navigate(publicPlaylistPath(handle, playlist.id));
        }}
        data-no-navigate
        className="w-full flex items-center gap-3 p-3 mt-2 rounded-xl bg-white/[0.04] border border-white/[0.08] hover:bg-white/[0.07] transition-colors text-left relative overflow-hidden"
      >
        <div className="w-12 h-12 rounded-lg bg-white/[0.06] flex items-center justify-center overflow-hidden flex-shrink-0">
          {cover ? (
            <img src={cover} alt="" className="w-full h-full object-cover" />
          ) : (
            <UserRound className="w-5 h-5 text-zinc-500" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-white truncate">{playlist.name}</p>
          <p className="text-xs text-zinc-500 truncate mt-0.5">@{handle}</p>
          <p className="text-xs text-zinc-500 mt-1">
            {_copy('bookmarks.playlist.itemsCount', { count: formatCount(playlist.itemCount ?? 0) as unknown as number })}
          </p>
        </div>
      </button>
    );
  }

  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        navigate(profilePath(handle));
      }}
      data-no-navigate
      className="w-full flex items-center gap-3 p-3 mt-2 rounded-xl bg-white/[0.04] border border-white/[0.08] hover:bg-white/[0.07] transition-colors text-left relative overflow-hidden"
    >
      <div className="w-12 h-12 rounded-lg bg-white/[0.06] flex items-center justify-center overflow-hidden flex-shrink-0">
        {avatarUrl ? (
          <img src={avatarUrl} alt="" className="w-full h-full object-cover" />
        ) : (
          <UserRound className="w-5 h-5 text-zinc-500" />
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="inline-flex items-baseline gap-1 shrink min-w-0">
            <span className="text-sm font-semibold text-white truncate">{displayName}</span>
            <BadgeIcon
              badgeBalance={user.badgeBalance ?? 0}
              username={handle}
              className="w-[1em] h-[1em]"
            />
          </span>
          {(user.isVerified || user.is_verified) && (
            <CheckCircle className="w-3.5 h-3.5 text-white shrink-0 ml-1" />
          )}
        </div>
        <p className="text-xs text-zinc-500 truncate mt-0.5">@{handle}</p>
        {bio && <p className="text-xs text-slate-50 truncate mt-0.5">{bio}</p>}
        {showCount && (
        <div className="flex items-center gap-1.5 mt-1">
          <span className="text-xs text-zinc-500">
            <span className="font-semibold text-zinc-300">{formatCount(followers)}</span>{_copy("copy.734016725161", { defaultValue: " Followers" })}</span>
        </div>
        )}
      </div>
    </button>
  );
}
