import { useTranslation as _useCopy } from 'react-i18next';
import { personName, shortWallet } from '@/lib/person-name';
import { personMenu } from '@/lib/item-menu';
/**
 * Profile Hover Card
 * ==================
 * Shows a mini profile preview on avatar hover in the feed.
 * Fetches profile data lazily on hover with follow/unfollow support.
 */

import { useState, useCallback, useEffect, useRef } from 'react';
import { LiquidGlassBubble2 } from '@/components/ui/liquid-glass-bubble-2';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import UserPlus from "@/components/ui/cut-icons/add-account";

import { CheckCircle } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { HoverCard, HoverCardTrigger, HoverCardContent } from '@/components/ui/hover-card';
import { nothingHovers } from '@/lib/nothing-hovers';
import { NameBadge } from '@/components/app/NameBadge';
import { VerifiedBadge } from '@/components/app/VerifiedBadge';
import { NewMemberChip } from '@/components/app/NewMemberChip';
import { getBadgeUrl } from '@/lib/staking-badges';
import { buildAvatarUrl } from '@/lib/media-url';
import { getAccountInfo } from '@/lib/api/dehub/users';
import { isFollowing as checkIsFollowing } from '@/lib/api/dehub/social';
import { seedProfileCache } from '@/lib/profile-cache-seed';
import { useAuth } from '@/contexts/AuthContext';
import { useFollow } from '@/hooks/use-follow';
import { mapUserToProfile } from '@/hooks/use-dehub-profile';
import { toast } from 'sonner';
import type { DeHubUser } from '@/lib/api/dehub/types';

import { formatCount as formatShortCount } from '@/lib/format-count';
import { profilePath } from '@/lib/profile-path';
import { followCountsHidden } from '@/lib/follow-counts';
import { localTimeLine, useProfileLocalTime } from '@/hooks/use-profile-local-time';
import { countWord } from '@/lib/count-word';
interface ProfileHoverCardProps {
  /** The wallet address / creator ID */
  creatorId?: string;
  /** Username handle (without @) */
  creatorUsername?: string;
  /** Display name */
  displayName?: string;
  /** Avatar URL */
  avatarUrl?: string;
  /** Whether user is verified */
  verified?: boolean;
  /** Badge balance from feed data */
  badgeBalance?: number;
  /** The trigger element (avatar button) */
  children: React.ReactNode;
}

interface ProfileData {
  address: string;
  username: string | null;
  displayName: string | null;
  bio: string | null;
  avatarUrl: string | undefined;
  verified: boolean;
  followers: number;
  following: number;
  badgeBalance: number;
  isFollowing: boolean;
  isOwnProfile: boolean;
  /** Set only when they switched on "show my local time". */
  timeZone: string | null;
  /** They switched off "Show my follower numbers". */
  hideCounts: boolean;
}

/** Lives inside the open card only, so closed cards never follow the address. */
function OnPageChange({ run }: { run: () => void }) {
  const { pathname } = useLocation();
  const opened = useRef(pathname);
  useEffect(() => {
    if (pathname !== opened.current) run();
  }, [pathname, run]);
  return null;
}

export function ProfileHoverCard(props: ProfileHoverCardProps) {
  // On a phone nothing can bring the card up, and every post in a feed has one.
  const [phone] = useState(nothingHovers);
  return phone ? <>{props.children}</> : <HoveredProfileCard {...props} />;
}

function HoveredProfileCard({
  creatorId,
  creatorUsername,
  displayName,
  avatarUrl,
  verified,
  badgeBalance,
  children,
}: ProfileHoverCardProps) {
  const { t: _copy } = _useCopy();
  const { walletAddress, openLoginModal } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const fetchedRef = useRef<string | null>(null);
  const localTime = useProfileLocalTime(profile?.timeZone);

  // Shared cross-surface follow state (optimistic override wins over fetched value)
  const { isFollowing: followOverride, toggleFollow } = useFollow(profile?.address);
  const effectiveFollowing = followOverride ?? profile?.isFollowing ?? false;

  const userId = creatorId || creatorUsername;
  const isOwnProfile = walletAddress && creatorId?.toLowerCase() === walletAddress.toLowerCase();

  // The feed stays mounted behind the page it opens. A card that is still open,
  // or about to open, would lose its avatar and land in the top left corner of
  // the next page, so it goes at once and waits for the pointer to come back.
  const [open, setOpen] = useState(false);
  const [left, setLeft] = useState(false);
  const leftRef = useRef(false);
  const leave = useCallback(() => { leftRef.current = true; setLeft(true); setOpen(false); }, []);
  const comeBack = useCallback(() => { leftRef.current = false; setLeft(false); }, []);

  const handleOpenChange = useCallback(async (open: boolean) => {
    if (open && leftRef.current) return;
    setOpen(open);
    if (!open || !userId || fetchedRef.current === userId) return;

    setIsLoading(true);
    try {
      const user: DeHubUser = await getAccountInfo(userId, walletAddress || undefined);
      const address = user.address || user.wallet_address || creatorId || '';
      const uname = user.username || creatorUsername || null;

      // Resolve follower counts
      const followerCount = typeof user.followers === 'number'
        ? user.followers
        : (user.follower_count ?? (Array.isArray(user.followers) ? user.followers.length : 0));
      const followingCount = user.following_count ?? (Array.isArray(user.followings) ? user.followings.length : 0);

      // Check if we're following this user
      let following = user.isFollowing ?? false;
      if (!following && walletAddress && address && walletAddress.toLowerCase() !== address.toLowerCase()) {
        try {
          following = await checkIsFollowing(address);
        } catch { /* ignore */ }
      }

      setProfile({
        address,
        username: uname,
        displayName: user.displayName || user.display_name || displayName || null,
        bio: user.bio || user.aboutMe || null,
        avatarUrl: buildAvatarUrl(address, user.avatarImageUrl || user.avatarUrl || user.avatar_url),
        verified: user.isVerified || user.is_verified || verified || false,
        followers: followerCount,
        following: followingCount,
        badgeBalance: user.badgeBalance ?? badgeBalance ?? 0,
        isFollowing: following,
        isOwnProfile: walletAddress?.toLowerCase() === address.toLowerCase(),
        timeZone: typeof user.customs?.publicTimeZone === 'string' ? user.customs.publicTimeZone : null,
        hideCounts: followCountsHidden(user as { customs?: Record<string, unknown> | null; followerCountVisible?: boolean }),
      });
      fetchedRef.current = userId;

      // Warm the profile PAGE's query cache with this fetch: hovering a user
      // then clicking through to /:username used to redo the whole
      // username→address lookup — now the page finds the profile already
      // cached and goes straight to fetching content (2 hops → 1).
      if (uname) {
        try {
          const mapped = mapUserToProfile(user);
          queryClient.setQueryData(
            ['dehub-profile', uname, walletAddress || undefined],
            { ...mapped, isFollowing: following },
          );
        } catch { /* mapping is best-effort — the page falls back to its own fetch */ }
      }
    } catch {
      // Silently fail — hover card just won't show data
    } finally {
      setIsLoading(false);
    }
  }, [userId, walletAddress, creatorId, creatorUsername, displayName, verified, badgeBalance]);

  const handleFollow = useCallback(() => {
    if (!walletAddress) { openLoginModal(); return; }
    if (!profile?.address) return;
    // Optimistic: bump follower count locally, revert on error (button state
    // itself comes from the shared override which flips instantly).
    setProfile(prev => prev ? { ...prev, followers: prev.followers + 1 } : null);
    toggleFollow(false, {
      name: profile.displayName || profile.username || _copy("copy.04f8996da763", { defaultValue: "user" }),
      onError: () => {
        setProfile(prev => prev ? { ...prev, followers: Math.max(0, prev.followers - 1) } : null);
        toast.error(_copy("copy.add025e2b83c", { defaultValue: "Couldn't follow" }));
      },
    });
  }, [walletAddress, openLoginModal, profile, toggleFollow, _copy]);

  const handleNavigate = useCallback(() => {
    leave();
    const cleanUsername = (profile?.username || creatorUsername)?.replace('@', '');
    if (cleanUsername) {
      navigate(profilePath(cleanUsername));
    } else if (creatorId) {
      navigate(`/app/profile?id=${creatorId}`);
    }
  }, [leave, profile, creatorUsername, creatorId, navigate]);

  const formatCount = (n: number) => formatShortCount(n);

  // Don't wrap if no user to show
  if (!userId) return <>{children}</>;

  const badgeUrl = profile ? getBadgeUrl(profile.badgeBalance, profile.username || '') : null;

  return (
    <HoverCard open={open} openDelay={400} closeDelay={200} onOpenChange={handleOpenChange}>
      <HoverCardTrigger asChild onPointerEnter={comeBack} onClick={leave}>
        {children}
      </HoverCardTrigger>
      {!left && <HoverCardContent
        side="bottom"
        align="start"
        sideOffset={8}
        data-profile-hover-card
        className="w-72 rounded-2xl p-0 bg-white/[0.06] backdrop-blur-[28px] backdrop-saturate-150 border border-white/15 shadow-[0_8px_32px_rgba(0,0,0,0.45)]"
      >
        <OnPageChange run={leave} />
        {isLoading ? (
          <div aria-hidden className="p-4">
            <div className="mb-3 flex items-start justify-between">
              <div className="theme-skeleton h-14 w-14 rounded-full" />
              <div className="theme-skeleton h-8 w-20 rounded-lg" />
            </div>
            <div className="theme-skeleton h-3.5 w-32 rounded" />
            <div className="theme-skeleton mt-2 h-2.5 w-20 rounded" />
            <div className="theme-skeleton mt-4 h-2.5 w-full rounded" />
          </div>
        ) : profile ? (
          <div className="p-4">
            {/* Top row: Avatar + Follow button */}
            <div className="flex items-start justify-between mb-3">
              <button {...personMenu(profile.username, profile.address)} onClick={handleNavigate} className="cursor-pointer">
                <Avatar className="w-14 h-14">
                  {profile.avatarUrl && (
                    <AvatarImage src={profile.avatarUrl} />
                  )}
                  <AvatarFallback className="bg-zinc-700 text-white font-medium text-lg">
                    {(profile.displayName || profile.username || '?')[0]?.toUpperCase()}
                  </AvatarFallback>
                </Avatar>
              </button>
              {!profile.isOwnProfile && !effectiveFollowing && (
                <button
                  type="button"
                  onClick={handleFollow}
                  data-follow-btn
                  className="inline-flex items-center gap-1.5 px-3 h-7 rounded-lg text-xs font-medium bg-white/10 hover:bg-white/15 text-white border border-white/15 transition-colors disabled:opacity-60"
                >
                  <UserPlus className="w-3.5 h-3.5" />{_copy("copy.641d1ef657bd", { defaultValue: "Follow" })}</button>
              )}
              {!profile.isOwnProfile && effectiveFollowing && (
                <span className="px-3.5 py-1.5 rounded-xl text-xs font-medium text-white/80 bg-white/5 border border-white/10">{_copy("copy.ec7a1a6ce401", { defaultValue: "Following" })}</span>
              )}
            </div>

            {/* Name + handle */}
            <button {...personMenu(profile.username, profile.address)} onClick={handleNavigate} className="cursor-pointer text-left">
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-baseline gap-1 shrink min-w-0">
                  <span className="font-semibold text-white text-sm truncate max-w-[180px] leading-tight">
                    {personName(profile, shortWallet(profile.address))}
                  </span>
                  <NameBadge address={profile.address} badgeBalance={profile.badgeBalance} username={profile.username || ''} />
                  {profile.verified && <VerifiedBadge />}
                </span>
                <NewMemberChip address={profile.address} className="ml-1" />
              </div>
              {profile.username && (
                <p className="text-white/60 text-xs mt-0.5">
                  @{profile.username.replace('@', '')}
                </p>
              )}
            </button>

            {/* Bio */}
            {profile.bio && (
              <p className="text-white/80 text-xs leading-relaxed mt-2 line-clamp-2">
                {profile.bio}
              </p>
            )}

            {localTime && (
              <p className="text-white/60 text-xs mt-2 truncate" title={profile.timeZone ?? undefined}>
                {localTimeLine(_copy as never, localTime, profile.timeZone)}
              </p>
            )}

            {/* Stats */}
            {(!profile.hideCounts || profile.isOwnProfile) && (
            <div className="flex items-center gap-4 mt-3">
              <span className="text-xs">
                <span className="text-white font-semibold">{formatCount(profile.following)}</span>
                <span className="text-white/60 ml-1">{_copy("copy.344b4271ca01", { defaultValue: "Following" })}</span>
              </span>
              <span className="text-xs">
                <span className="text-white font-semibold">{formatCount(profile.followers)}</span>
                <span className="text-white/60 ml-1">{countWord(_copy("copy.a145ab342a4a", { defaultValue: "Followers" }), profile.followers)}</span>
              </span>
            </div>
            )}
          </div>
        ) : null}
      </HoverCardContent>}
    </HoverCard>
  );
}
