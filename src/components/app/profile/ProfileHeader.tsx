import { ProfileFollowButton } from './ProfileFollowButton';
import { profileGem } from '@/lib/post-gift';
import { RollingCount } from '@/components/ui/rolling-count';
import { useTranslation as _useCopy } from 'react-i18next';
import { Star, EllipsisVertical, Loader2, Mail, Trophy } from "lucide-react";
import { JoinedInfo } from "./JoinedInfo";
import { readContactEmail } from "@/lib/account-type";
import Pencil from "@/components/ui/cut-icons/edit";
import Copy from "@/components/ui/cut-icons/copy";
import Wallet from "@/components/ui/cut-icons/wallet";
import Ban from "@/components/ui/cut-icons/blocked";

import MessageSquare from "@/components/ui/cut-icons/message-envelope";
import MoreVertical from "@/components/ui/cut-icons/morevertical";

import { Skeleton } from '@/components/ui/skeleton';
import { Suspense, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AuthContext } from '@/contexts/AuthContext';
import { saveOwnProfileImage, type ProfileImageKind } from '@/lib/profile-image-edit';
import { useProfileImageMenu } from './useProfileImageMenu';
import { useTranslation } from 'react-i18next';
import { useBadgeCeremony } from '@/hooks/use-badge-ceremony';
import { openBadgePromotion } from '@/lib/badge-showcase';
import { WRAP_YEAR, wrapUpInSeason, wrapUpPath } from '@/lib/year-wrap';
import { Button } from '@/components/ui/button';
import { UserAvatar } from '@/components/app/UserAvatar';
import { VerifiedBadge } from '@/components/app/VerifiedBadge';
import { TranslatableText, hasTranslatableText } from '@/components/app/TranslatableText';
import { BioTranslateButton } from '@/components/app/profile/BioTranslateButton';
import { ProfileLinksPill } from '@/components/app/profile/ProfileSocialLinks';
import { ProfileFieldsList } from '@/components/app/profile/ProfileFieldsList';
import { ProfileExperience } from '@/components/app/profile/ProfileExperience';
import { ProfileSong } from './ProfileSong';
import { ListeningCard } from './ListeningCard';
import { MomentArchive } from './MomentArchive';
import { StoryHighlights } from './StoryHighlights';
import { TotalReachPill } from '@/components/app/profile/TotalReachPill';
import { localTimeLine, useProfileLocalTime } from '@/hooks/use-profile-local-time';
import { MutualFollowers } from '@/components/app/profile/MutualFollowers';
import { useMutualFollowers } from '@/hooks/use-mutual-followers';
import { StreamerLevelCard } from '@/components/app/live/StreamerLevelCard';
import { StreamerBadge } from '@/components/app/live/StreamerBadge';
import { PinnedCommunities } from '@/components/app/communities/PinnedCommunities';
import { PinnedCommunityStrip, PinnedCommunityWash, featuredPinnedCommunity } from './PinnedCommunityStage';
import { usePinnedCommunities } from '@/hooks/use-communities';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '@/components/ui/drawer';
import { cn } from '@/lib/utils';
import { useImmersiveDesktop } from '@/lib/feed-view-mode';
import { PROFILE_BADGE_SIZE } from '@/lib/badge-poster-bounds';
import { buildAvatarCdnFallbackUrl, cdnImageSrcSet } from '@/lib/media-url';
import { NameBadge } from '@/components/app/NameBadge';
import { NewMemberChip } from '@/components/app/NewMemberChip';
import { EarlySupporterChip } from '@/components/app/EarlySupporterChip';
import { showEarlySupporterBadge } from '@/lib/early-supporter-pref';
import { CategoryBadge } from '@/components/app/profile/ProfileNameBadges';
import { readBadgeLayout, type NameBadgeId } from '@/lib/badge-order';
import { useMilestones } from '@/hooks/use-milestones';
import { toast } from 'sonner';
import { DISPLAY_WALLET_OVERRIDES, getDefaultBanner, type TabValue } from './ProfileConstants';
import type { ProfileData } from '@/hooks/use-dehub-profile';
import { useNavigate } from 'react-router-dom';
import { openDmDock } from '@/hooks/use-dm-dock';
import { useGameLobbies } from '@/hooks/use-game-lobbies';
import { useLobbyDetails } from '@/components/app/arcade/LobbyDetails';
import { useLiveTarget } from '@/hooks/use-live-creators';
import { LiveRipple } from '@/components/app/LiveRipple';
import { MomentFace, useFaceMoment } from '@/components/app/stories/MomentFace';
import { viewerShareUrl } from '@/lib/share-url';
import { trackShare } from '@/lib/analytics';
import { ProfilePetCard } from '@/components/app/pet/profile-pet';
import './immersive-profile.css';

import { formatCount } from '@/lib/format-count';
import { usesRoundProfileAvatar } from '@/lib/theme-light';
import { useAppTheme } from '@/contexts/ThemeContext';
import { BadgeMuseumPanel } from './badge-panel';
import { countWord } from '@/lib/count-word';

export interface ProfileHeaderProps {
  profile: ProfileData;
  apiProfile: ProfileData | undefined;
  isViewingOwnProfile: boolean | undefined;
  isAuthenticated: boolean;
  badgeUrl: string | null;
  /** Tier by name, for the promotion ceremony. */
  badgeTier?: string | null;
  // Follow state
  isFollowing: boolean;
  isPending: boolean;
  isTargetPrivate: boolean;
  isFollowLoading: boolean;
  handleFollow: () => void;
  handleUnfollow: () => void;
  // Subscriptions
  isSubscribed: boolean;
  hasPlans: boolean;
  // Actions
  setFullscreenImage: (url: string | null) => void;
  setActiveTab: (tab: TabValue) => void;
  // Share sheet
  shareSheetOpen: boolean;
  setShareSheetOpen: (open: boolean) => void;
  setLoginModalOpen: (open: boolean) => void;
  // Options drawer content
  ShareOptions: React.ComponentType;
  // Privacy
  showFollowersFollowing: boolean;
  /** Per-list visibility; fall back to showFollowersFollowing when not given. */
  showFollowersList?: boolean;
  showFollowingList?: boolean;
  hideFollowerCounts: boolean;
  // Followers list
  setFollowListType: (type: 'followers' | 'following') => void;
  setFollowListDrawerOpen: (open: boolean) => void;
  // Bio translation
  translatedBio: string | null;
  setTranslatedBio: (bio: string | null) => void;
  // Block state
  isBlocked?: boolean;
  isFetchingProfile?: boolean;
}

export function ProfileHeader({
  profile,
  apiProfile,
  isViewingOwnProfile,
  isAuthenticated,
  badgeUrl,
  badgeTier,
  isFollowing,
  isPending,
  isTargetPrivate,
  isFollowLoading,
  handleFollow,
  handleUnfollow,
  isSubscribed,
  hasPlans,
  setFullscreenImage,
  setActiveTab,
  shareSheetOpen,
  setShareSheetOpen,
  setLoginModalOpen,
  ShareOptions,
  showFollowersFollowing,
  showFollowersList = showFollowersFollowing,
  showFollowingList = showFollowersFollowing,
  hideFollowerCounts,
  setFollowListType,
  setFollowListDrawerOpen,
  translatedBio,
  setTranslatedBio,
  isBlocked = false,
  isFetchingProfile = false,
}: ProfileHeaderProps) {
  const { t: _copy } = _useCopy();
  const navigate = useNavigate();

  const { t } = useTranslation();
  // Colourful (karincatraders' profile, Requests 58430b4a): the wallet joins
  // the @handle line; colourful-profile.css does the rest of the look.
  const { theme, themeChoice } = useAppTheme();
  const roundAvatar = usesRoundProfileAvatar(themeChoice);
  const colourful = themeChoice === 'colourful';
  const media = theme === 'scroller' || theme === 'immersive';
  const [expanded, setExpanded] = useState(false);
  const header = useRef<HTMLDivElement>(null);
  const previous = useRef<{
    height: number;
    top: number;
    banner?: HTMLImageElement;
    opacity?: string;
    crop?: string;
  } | null>(null);
  const toggleDetails = () => {
    const node = header.current;
    const info = node?.querySelector<HTMLElement>('[data-channel-info]');
    if (media && node && info && typeof node.animate === 'function' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const box = node.getBoundingClientRect();
      // Capture the current frame before React removes the cover on Less.
      const cover = theme === 'scroller' ? node.querySelector<HTMLElement>('[data-profile-cover], [data-cover-exit]') : null;
      const style = cover ? getComputedStyle(cover) : null;
      const image = cover?.querySelector('img');
      previous.current = {
        height: box.height,
        // The channel's padding changes when the banner takes the toolbar.
        // Track the actual identity rather than its padded container.
        top: (info.querySelector('[data-profile-name]') ?? info).getBoundingClientRect().top - box.top,
        banner: image?.cloneNode(false) as HTMLImageElement | undefined,
        opacity: style?.opacity,
        crop: style?.clipPath,
      };
    }
    setExpanded(value => !value);
  };
  useLayoutEffect(() => {
    const node = header.current;
    const before = previous.current;
    previous.current = null;
    const info = node?.querySelector<HTMLElement>('[data-channel-info]');
    if (!node || !before || !info) return;
    const box = node.getBoundingClientRect();
    const anchor = info.querySelector('[data-profile-name]') ?? info;
    const offset = before.top - (anchor.getBoundingClientRect().top - box.top);
    const timing = { duration: expanded ? 290 : 230, easing: 'cubic-bezier(.22,.75,.22,1)' };
    const clips = [
      node.animate([{ height: before.height + 'px' }, { height: box.height + 'px' }], timing),
      info.animate([{ translate: '0 ' + offset + 'px' }, { translate: '0 0' }], timing),
    ];
    const cover = node.querySelector<HTMLElement>('[data-profile-cover]');
    const hidden = { opacity: 0, clipPath: 'inset(0 0 100%)' };
    const visible = { opacity: 1, clipPath: 'inset(0)' };
    const current = before.opacity != null
      ? { opacity: before.opacity, clipPath: before.crop === 'none' ? 'inset(0)' : before.crop }
      : undefined;
    let exit: HTMLImageElement | undefined;
    if (expanded && cover && theme === 'scroller') {
      clips.push(cover.animate([current ?? hidden, visible], timing));
    } else if (!expanded && before.banner && theme === 'scroller') {
      // Only a decorative picture survives the collapse. The old button
      // cannot receive taps or keyboard focus while the content moves up.
      exit = before.banner;
      exit.alt = '';
      exit.dataset.coverExit = '';
      exit.className = 'pointer-events-none absolute inset-x-0 top-0 aspect-[3/1] w-full object-cover';
      node.prepend(exit);
      const fade = exit.animate([current ?? visible, hidden], { ...timing, fill: 'forwards' });
      fade.onfinish = () => exit?.remove();
      clips.push(fade);
    }
    return () => {
      clips.forEach(clip => clip.cancel());
      exit?.remove();
    };
  }, [expanded, theme]);
  useEffect(() => setExpanded(false), [profile.walletAddress, theme]);
  const showDetails = !media || expanded;
  // Immersive: phones hang the avatar over the banner's edge, desktop writes
  // the whole identity on the banner. What "more" reveals opens under both.
  const stage = theme === 'immersive';
  const wideStage = !!useImmersiveDesktop() && stage;
  // The links pill sits in the card's bottom corner: on the mutuals row when
  // one shows, otherwise at the end of the Following/Followers line.
  const mutualFollowers = useMutualFollowers({ profileAddress: apiProfile?.walletAddress, enabled: !isViewingOwnProfile });
  const localTime = useProfileLocalTime(profile.customs?.publicTimeZone);
  const hasMutualsRow = !isViewingOwnProfile && !mutualFollowers.isLoading && mutualFollowers.mutuals.length > 0;
  const linksOnCountsRow = !hasMutualsRow && (!hideFollowerCounts || isViewingOwnProfile);
  const messageSettings = (apiProfile as (ProfileData & {
    dmSettings?: { disables?: string[] } | Array<{ disables?: string[] }>;
    dmSetting?: { disables?: string[] } | Array<{ disables?: string[] }>;
  }) | undefined)?.dmSettings ?? (apiProfile as (ProfileData & {
    dmSetting?: { disables?: string[] } | Array<{ disables?: string[] }>;
  }) | undefined)?.dmSetting;
  const dmDisables = Array.isArray(messageSettings)
    ? messageSettings[0]?.disables
    : messageSettings?.disables;
  // NEW_DM closes new conversations as well as ALL. Existing threads remain
  // available in Messages, but this profile control always starts a new one.
  const canStartDirectMessage = !dmDisables?.some((value) => {
    const status = value.toUpperCase();
    return status === 'ALL' || status === 'NEW_DM';
  });
  const openDirectMessage = () => {
    if (!isAuthenticated) {
      setLoginModalOpen(true);
      return;
    }
    const address = apiProfile?.walletAddress ?? profile.walletAddress;
    if (!address) return;
    openDmDock({
      address,
      username: profile.handle?.replace('@', ''),
      displayName: profile.name,
      avatarUrl: profile.avatarUrl,
    });
  };
  // Badge promotion — own profile only, and only ever on the way up. It opens
  // the badge showcase with the ceremony as its opening, flying out of the
  // badge beside the name exactly as a click on it would.
  const badgeSlotRef = useRef<HTMLSpanElement>(null);
  const { ceremony, dismiss } = useBadgeCeremony({
    enabled: !!isViewingOwnProfile,
    address: apiProfile?.walletAddress ?? profile.walletAddress,
    tier: badgeTier,
    settled: !!apiProfile,
  });
  useEffect(() => {
    if (!ceremony) return;
    const slot = badgeSlotRef.current;
    openBadgePromotion(ceremony.from, ceremony.to, (slot?.firstElementChild as HTMLElement | null) ?? slot);
    // Marked seen as it starts: the showcase owns it from here.
    dismiss();
  }, [ceremony, dismiss]);

  // The chips by the name (new member, onboarding, early supporter and the
  // milestone badges) follow the owner's Badge Museum switch: off means none.
  const { data: museum } = useMilestones(profile.walletAddress);
  const showBadgeChips = !!museum && !museum.hidden;
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [avatarCdnFailed, setAvatarCdnFailed] = useState(false);
  // The badge rides on the last word so a wrapping name never leaves it
  // alone on a line of its own.
  // Badges by the name, in the order the owner arranged them (Requests
  // 0c38db9c): some beside the name, some under it.
  const profileCustoms = profile.customs as Record<string, unknown> | undefined;
  const badgeLayout = readBadgeLayout(profileCustoms);
  const firstLoose = badgeLayout.beside.findIndex((id) => id !== 'nft' && id !== 'streamer');
  const gluedBadges = firstLoose < 0 ? badgeLayout.beside : badgeLayout.beside.slice(0, firstLoose);
  const looseBadges = firstLoose < 0 ? [] : badgeLayout.beside.slice(firstLoose);
  const nameBadge = (id: NameBadgeId, className?: string) => {
    switch (id) {
      case 'nft':
        return (
          <span key={id} ref={badgeSlotRef} className={cn('inline-flex items-center empty:ml-0', className)}>
            <NameBadge address={profile.walletAddress} src={badgeUrl} artworkSize={`${PROFILE_BADGE_SIZE}px`} />
          </span>
        );
      case 'streamer':
        return <StreamerBadge key={id} address={profile.walletAddress} canSelect={!!isViewingOwnProfile} className={className} />;
      case 'early':
        return showEarlySupporterBadge(profileCustoms, showBadgeChips)
          ? <EarlySupporterChip key={id} className={className} address={profile.walletAddress} username={profile.handle} />
          : null;
      case 'category':
        return <CategoryBadge key={id} className={className} customs={profileCustoms} />;
      default:
        return null;
    }
  };
  const nameSplit = (profile.name ?? '').lastIndexOf(' ');
  const nameHead = nameSplit > 0 ? profile.name.slice(0, nameSplit + 1) : '';
  const nameTail = nameSplit > 0 ? profile.name.slice(nameSplit + 1) : profile.name;
  const cdnFallbackUrl = buildAvatarCdnFallbackUrl(profile.walletAddress || '', profile.avatarUrl);
  // On desktop the first pinned community with art dresses the header
  // instead of sitting in it as a card.
  const { data: pinnedCommunities = [] } = usePinnedCommunities(profile.walletAddress);
  const featuredCommunity = media ? null : featuredPinnedCommunity(pinnedCommunities);
  const [pinPickerOpen, setPinPickerOpen] = useState(false);
  const [pinMoreOpen, setPinMoreOpen] = useState(false);
  const hasMorePins = pinnedCommunities.filter(pin => pin.communities).length > 1;

  const coverSrc = profile.coverUrl || getDefaultBanner(profile.walletAddress);

  // Right-click / hold menu and paste on the picture and banner. The owner
  // saves straight from here; everyone else can only copy.
  const queryClient = useQueryClient();
  // Read softly: the state gallery draws this header with no auth provider.
  const auth = useContext(AuthContext);
  const refreshUser = auth?.refreshUser;
  const patchUser = auth?.patchUser;
  const [savingImage, setSavingImage] = useState<ProfileImageKind | null>(null);
  const saveImage = useCallback(async (kind: ProfileImageKind, file: File | null) => {
    const address = profile.walletAddress;
    if (!address || !refreshUser || !patchUser) return;
    setSavingImage(kind);
    try {
      await saveOwnProfileImage(kind, file, { address, queryClient, refreshUser, patchUser: patchUser as (p: Record<string, unknown>) => void });
      toast.success(
        kind === 'avatar'
          ? (file ? t('profileImage.avatarSaved', 'Profile picture updated') : t('profileImage.avatarRemoved', 'Profile picture removed'))
          : (file ? t('profileImage.coverSaved', 'Banner updated') : t('profileImage.coverRemoved', 'Banner removed')),
      );
    } catch (err) {
      toast.error((err as Error)?.message || t('settings.failedUpdateProfile'));
    } finally {
      setSavingImage(null);
    }
  }, [profile.walletAddress, queryClient, refreshUser, patchUser, t]);
  const ownsImages = !!isViewingOwnProfile && !!profile.walletAddress;
  const coverMenu = useProfileImageMenu({
    kind: 'cover',
    canEdit: ownsImages,
    imageUrl: coverSrc,
    hasImage: !!profile.coverUrl,
    onFile: (file) => saveImage('cover', file),
    onRemove: () => saveImage('cover', null),
  });
  // With a Moment up, a tap on the picture plays it; the full-size photo moves to the hold menu.
  const avatarMoment = useFaceMoment(apiProfile?.walletAddress ?? profile.walletAddress);
  const hostAddress = apiProfile?.walletAddress ?? profile.walletAddress;
  const liveTarget = useLiveTarget(hostAddress, profile.handle);
  const rooms = useGameLobbies();
  const lobby = !isBlocked && !liveTarget && !avatarMoment ? rooms.find(room => room.hostAddress.toLowerCase() === hostAddress?.toLowerCase()) : undefined;
  const { select, details } = useLobbyDetails(rooms);
  const [pendingPhoto, setPendingPhoto] = useState<File | null>();
  const [photoUrl, setPhotoUrl] = useState('');
  useEffect(() => setPendingPhoto(undefined), [profile.walletAddress]);
  useEffect(() => {
    if (!pendingPhoto) return;
    const url = URL.createObjectURL(pendingPhoto);
    setPhotoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [pendingPhoto]);
  const avatarMenu = useProfileImageMenu({
    kind: 'avatar',
    canEdit: ownsImages,
    imageUrl: profile.avatarUrl,
    hasImage: !!profile.avatarUrl,
    onView: avatarMoment && profile.avatarUrl ? () => setFullscreenImage(profile.avatarUrl!) : undefined,
    onFile: setPendingPhoto,
    onRemove: () => setPendingPhoto(null),
  });
  const savingSpinner = (
    <span data-keep-dark="" className="absolute inset-0 z-[1] grid place-items-center bg-black/35" aria-hidden>
      <Loader2 className="h-6 w-6 animate-spin text-white" />
    </span>
  );

  const walletButton = isViewingOwnProfile && profile.walletAddress ? (() => {
    const displayAddr = DISPLAY_WALLET_OVERRIDES[profile.walletAddress!.toLowerCase()] || profile.walletAddress!;
    return (
      <button
        onClick={() => {
          navigator.clipboard.writeText(profile.walletAddress!);
          toast.success(_copy("copy.b00057d60b08", { defaultValue: "Address copied" }));
        }}
        data-profile-wallet
        className={cn("flex items-center gap-1.5 text-zinc-500 text-sm hover:text-zinc-300 transition-colors group", !colourful && "mt-1")}
      >
        <Wallet className="w-3.5 h-3.5" />
        <span className="font-mono">
          {displayAddr.slice(0, 6)}...{displayAddr.slice(-4)}
        </span>
        <Copy className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
      </button>
    );
  })() : null;

  const followingLink = (showFollowingList || isViewingOwnProfile) ? (
    <button 
      onClick={() => {
        setFollowListType('following');
        setFollowListDrawerOpen(true);
      }}
      className="hover:underline"
    >
      {profile.following != null ? (
        <><span className="font-bold text-white">{formatCount(profile.following)}</span><span className="text-zinc-500 ml-1">{t('profile.following')}</span></>
      ) : (
        <Skeleton className="h-4 w-16 rounded bg-white/10" />
      )}
    </button>
  ) : (
    <div className="flex items-center">
      {profile.following != null ? (
        <><span className="font-bold text-white">{formatCount(profile.following)}</span><span className="text-zinc-500 ml-1">{t('profile.following')}</span></>
      ) : (
        <Skeleton className="h-4 w-16 rounded bg-white/10" />
      )}
    </div>
  );
  const followersLink = (showFollowersList || isViewingOwnProfile) ? (
    <button 
      onClick={() => {
        setFollowListType('followers');
        setFollowListDrawerOpen(true);
      }}
      className="hover:underline"
    >
      {profile.followers != null ? (
        <><RollingCount className="font-bold text-white" value={profile.followers} format={formatCount} /><span className="text-zinc-500 ml-1">{countWord(t('profile.followers'), profile.followers)}</span></>
      ) : (
        <Skeleton className="h-4 w-16 rounded bg-white/10" />
      )}
    </button>
  ) : (
    <div className="flex items-center">
      {profile.followers != null ? (
        <><RollingCount className="font-bold text-white" value={profile.followers} format={formatCount} /><span className="text-zinc-500 ml-1">{countWord(t('profile.followers'), profile.followers)}</span></>
      ) : (
        <Skeleton className="h-4 w-16 rounded bg-white/10" />
      )}
    </div>
  );
  const aboutTop = (
    <>
      {/* The song under the bio: tap to play; may start by itself for visitors. */}
      <ProfileSong customs={profile.customs as Record<string, unknown> | undefined} isOwn={!!isViewingOwnProfile} profileKey={profile.walletAddress} />
      {/* What they're playing on Riftn right now, with Listen along. */}
      <ListeningCard address={profile.walletAddress} isOwn={!!isViewingOwnProfile} customs={profile.customs as Record<string, unknown> | undefined} />

      <ProfileFieldsList fields={profile.profileFields} />
      {/* Where they work: company logos, tap for every job and its dates. */}
      <ProfileExperience experience={profile.experience} />
      {localTime && (
        <p className="mt-1 text-sm text-zinc-400" title={String(profile.customs?.publicTimeZone)}>
          {localTimeLine(t as never, localTime, profile.customs?.publicTimeZone)}
        </p>
      )}

      {/* Pinned Communities */}
      {profile.walletAddress && (
        <PinnedCommunities
          walletAddress={profile.walletAddress}
          isOwnProfile={!!isViewingOwnProfile}
        featuredId={featuredCommunity?.id}
          pickerOpen={pinPickerOpen}
          onPickerOpenChange={setPinPickerOpen}
          moreOpen={pinMoreOpen}
          onMoreOpenChange={setPinMoreOpen}
        />
      )}
    </>
  );
  const aboutBottom = (
    <>
      {/* Under the counts: the joined date, bio translate and the social links. */}
      <div data-profile-joined-row className="flex flex-wrap items-center gap-x-3 gap-y-2 mt-2 text-zinc-500 text-sm">
        {!(colourful && (!hideFollowerCounts || isViewingOwnProfile)) && <JoinedInfo date={profile.joinedDate} />}
        {hasTranslatableText(profile.bio) && !isViewingOwnProfile && (
          <BioTranslateButton
            bio={profile.bio}
            isTranslated={!!translatedBio}
            onTranslated={(t) => setTranslatedBio(t)}
            onShowOriginal={() => setTranslatedBio(null)}
          />
        )}
        {linksOnCountsRow && (
          <ProfileLinksPill customs={profile.customs} githubLogin={profile.githubLogin} fields={profile.profileFields} className="shrink-0" />
        )}
      </div>

      {/* The bottom row: mutual followers on the left, the creator's
          social icons tucked into the right-hand corner. The icons
          take this row whenever mutuals show, or the counts line is hidden. Each side
          carries its own top margin, so an empty row takes no space. */}
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          {!isViewingOwnProfile && (
            <MutualFollowers profileAddress={apiProfile?.walletAddress} />
          )}
        </div>
        {!linksOnCountsRow && (
          <ProfileLinksPill customs={profile.customs} githubLogin={profile.githubLogin} fields={profile.profileFields} className="shrink-0 mt-2" />
        )}
      </div>

      {/* Badge Museum: the rarest earned medals under the counts, only
          when the owner has switched it on in Settings (off by default). */}
      {profile.walletAddress && showBadgeChips && <Suspense fallback={null}><BadgeMuseumPanel address={profile.walletAddress} /></Suspense>}

      {isViewingOwnProfile && profile.walletAddress && <MomentArchive key={profile.walletAddress} profileAddress={profile.walletAddress} />}

      {/* The streamer ladder. Renders nothing for a profile that has
          never ended a stream, so a non-streamer's page is unchanged. */}
      {isViewingOwnProfile && (
        <StreamerLevelCard address={profile.walletAddress} className="mt-4" />
      )}

      {/* The creator's stream pet. Nothing for someone without one. */}
      {profile.walletAddress && (
        <Suspense fallback={null}>
          <ProfilePetCard address={profile.walletAddress} own={!!isViewingOwnProfile} className="mt-4" />
        </Suspense>
      )}
    </>
  );
  const bio = profile.bio && (
    <TranslatableText publicContent text={translatedBio || profile.bio} as="p"
      className={cn("profile-summary-bio mt-3 text-white/90 text-base leading-6",
        stage && !expanded ? (wideStage ? 'line-clamp-1' : 'line-clamp-2')
          : theme === 'scroller' && !expanded ? 'line-clamp-3' : 'block')} />
  );
  const expandButton = (
    <button type="button" data-profile-expand aria-expanded={expanded} onClick={toggleDetails}>
      {expanded ? t('copy.4fdd3b6201a2', { defaultValue: 'less' }) : t('copy.187897ce0afc', { defaultValue: 'more' })}
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
        <path d={expanded ? 'm2 8 4-4 4 4' : 'm2 4 4 4 4-4'} stroke="currentColor" fill="none" strokeWidth="1.5" />
      </svg>
    </button>
  );

  // Only ever on your own profile: nobody else can open your year.
  const wrapName = apiProfile?.handle ? apiProfile.handle.replace('@', '') : apiProfile?.walletAddress ?? profile.walletAddress;
  const wrapUp = isViewingOwnProfile && wrapName && wrapUpInSeason() ? wrapUpPath(wrapName) : null;

  return (
    <div ref={header} data-profile-header data-media-profile={media ? theme : undefined} data-profile-stage={wideStage ? '' : undefined} data-profile-art={featuredCommunity ? true : undefined} data-keep-dark={featuredCommunity ? true : undefined} className="rounded-xl border border-white/[0.12] bg-white/[0.03] backdrop-blur-[24px] overflow-hidden relative">
      {/* Cover Photo */}
      {(theme !== 'scroller' || expanded) && (isFetchingProfile && !profile.coverUrl ? (
        <Skeleton data-profile-cover className="aspect-[3/1] w-full bg-white/[0.06] rounded-none" />
      ) : (
        <button 
          data-profile-cover data-pull-through className="relative block aspect-[3/1] bg-zinc-800 w-full cursor-pointer"
          onClick={() => setFullscreenImage(profile.coverUrl || getDefaultBanner(profile.walletAddress))}
          {...coverMenu.targetProps}
        >
          {/* The cover is the profile's LCP element. It was always fetched at
              1500 px wide; a phone renders it at ~375 CSS px. */}
          <img
            src={coverSrc}
            srcSet={cdnImageSrcSet(profile.coverUrl, [480, 736, 1100, 1500])}
            sizes={wideStage ? '(min-width: 1700px) 1500px, 82vw' : '(min-width: 1024px) 700px, 100vw'}
            alt={_copy("copy.fa8d84566676", { defaultValue: "Cover" })}
            className="w-full h-full object-cover"
            fetchPriority="high"
            onLoad={(e) => e.currentTarget.parentElement!.style.setProperty('--profile-cover', `url("${e.currentTarget.currentSrc}")`)}
          />
          {/* Phone pull-to-refresh: the photo itself stretches up into the gap
              and two blur panes deepen toward the top (profile-pull.css). They
              reuse the file the photo loaded. */}
          <span data-profile-cover-blur="soft" aria-hidden />
          <span data-profile-cover-blur="deep" aria-hidden />
          {savingImage === 'cover' && savingSpinner}
        </button>
      ))}
      {coverMenu.menu}
      {details}
      {avatarMenu.menu}
      {ownsImages && pendingPhoto !== undefined && (
        <Drawer open onOpenChange={open => { if (!open) setPendingPhoto(undefined); }}>
          <DrawerContent className="items-center gap-4 pb-6">
            <DrawerHeader><DrawerTitle>{pendingPhoto ? t('settings.profilePicture') : t('profileImage.avatarRemove', 'Remove profile picture?')}</DrawerTitle></DrawerHeader>
            {pendingPhoto && photoUrl && <img className="size-32 rounded-full object-cover" alt="" src={photoUrl} />}
            <div className="flex flex-wrap gap-3">
              <Button variant="outline" onClick={() => setPendingPhoto(undefined)}>{t('common.cancel')}</Button>
              <Button disabled={!!savingImage} onClick={() => {
                setPendingPhoto(undefined);
                void saveImage('avatar', pendingPhoto);
              }}>{t('common.save')}</Button>
            </div>
          </DrawerContent>
        </Drawer>
      )}
      
      {/* Profile Content */}
      <div data-channel-info className="relative isolate flow-root px-4 sm:px-6 pb-4">
        {featuredCommunity && <PinnedCommunityWash community={featuredCommunity} />}
        {/* Avatar */}
        <div data-channel-controls className="relative -mt-12 sm:-mt-14 mb-1.5 flex items-end justify-between">
          <div className="relative [--profile-avatar-size:6rem] sm:[--profile-avatar-size:7rem] [--profile-avatar-radius:calc(var(--profile-avatar-size)/5)]" data-round-avatar={roundAvatar || undefined} data-profile-avatar data-tip-post={profile.walletAddress && !isViewingOwnProfile ? profileGem(profile.walletAddress) : undefined}>
              <svg data-profile-pull-ring aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none">
                <rect x="2" y="2" width="96" height="96" rx={roundAvatar ? "50%" : "20%"} pathLength="100" />
              </svg>
              <MomentFace address={apiProfile?.walletAddress ?? profile.walletAddress} name={profile.name} orbit className="rounded-avatar"
                onViewPhoto={profile.avatarUrl ? () => setFullscreenImage(profile.avatarUrl!) : undefined}>
                <span className="inline-flex align-top" data-live-orbit={lobby ? 'lg' : undefined} data-game-lobby>
                {lobby && <span data-live-orbit-ring aria-hidden />}
                <LiveRipple ids={[apiProfile?.walletAddress ?? profile.walletAddress, profile.handle]} size="lg" orbit className="rounded-avatar">
                <button 
                  data-keep-dark
                  data-pull-through
                  data-own-avatar={isViewingOwnProfile ? '' : undefined}
                  className="relative size-[var(--profile-avatar-size)] rounded-[var(--profile-avatar-radius)] p-0 cursor-pointer disabled:cursor-default"
                  aria-label={lobby ? t('arcade.viewLobby', { defaultValue: 'View Chartopia lobby' }) : undefined}
                  onClick={() => lobby ? select(lobby.code) : profile.avatarUrl && setFullscreenImage(profile.avatarUrl)}
                  // Kept clickable for the owner with no picture yet, so the
                  // right-click / hold menu (Change, Paste) still reaches it.
                  disabled={!profile.avatarUrl && !ownsImages && !avatarMoment && !lobby}
                  {...avatarMenu.targetProps}
                >
                  {profile.avatarUrl && !avatarCdnFailed ? (
                    <img
                      src={avatarFailed ? cdnFallbackUrl : profile.avatarUrl}
                      alt={profile.name}
                      className="profile-avatar-face block w-full h-full rounded-[inherit] object-cover"
                      onError={() => avatarFailed ? setAvatarCdnFailed(true) : setAvatarFailed(true)}
                    />
                  ) : (
                    <UserAvatar
                      name={profile.name}
                      handle={profile.handle}
                      size="lg"
                      className="profile-avatar-face w-full h-full rounded-[inherit]"
                    />
                  )}
                  {savingImage === 'avatar' && <span className="contents [&>span]:rounded-[inherit]">{savingSpinner}</span>}
                </button>
                </LiveRipple>
                </span>
              </MomentFace>
          </div>
          <div data-profile-actions className="-mr-1 sm:-mr-3 mt-[60px] sm:mt-[68px] self-start flex items-center gap-2">
              {isViewingOwnProfile ? (
                <>
                  {wrapUp && (
                    <Button
                      variant="glass"
                      size="sm"
                      data-profile-wrap-up
                      className="gap-2 max-[374px]:px-2.5 max-[374px]:gap-1.5"
                      onClick={() => navigate(wrapUp)}
                    >
                      <Trophy className="w-4 h-4" />{t('year.profileButton', { year: WRAP_YEAR, defaultValue: '{{year}} wrap up' })}</Button>
                  )}
                  {/* Beside the wrap up, phones keep just the pencil so the row fits. */}
                  <Button
                    variant="glass"
                    size="sm"
                    data-profile-edit
                    className="gap-2"
                    aria-label={_copy("copy.fec2ac0f4cf1", { defaultValue: "Edit profile" })}
                    onClick={() => navigate('/app/settings?highlight=display-name')}
                  >
                    <Pencil className="w-4 h-4" /><span className={wrapUp ? 'hidden sm:inline' : undefined}>{_copy("copy.fec2ac0f4cf1", { defaultValue: "Edit profile" })}</span></Button>
                </>
              ) : isBlocked ? (
                <Button 
                  size="sm" 
                  variant="outline"
                  className="border-red-500/50 text-red-400 gap-2 cursor-default"
                  disabled
                >
                  <Ban className="w-4 h-4" />{_copy("copy.18f2a0947f9d", { defaultValue: "Blocked" })}</Button>
              ) : isFetchingProfile && profile.isFollowing == null && profile.isPending == null ? (
                <Skeleton className="h-9 w-24 rounded-xl bg-white/10" />
              ) : (
                <>
                    <ProfileFollowButton profile={profile} apiProfile={apiProfile} isViewingOwnProfile={isViewingOwnProfile} isBlocked={isBlocked} isFetchingProfile={isFetchingProfile} isFollowing={isFollowing} isPending={isPending} isTargetPrivate={isTargetPrivate} isFollowLoading={isFollowLoading} handleFollow={handleFollow} handleUnfollow={handleUnfollow} />
                    {/* Followers can subscribe to the creator's pinned plans. */}
                  {isFollowing && !isSubscribed && hasPlans && (
                    <Button
                      size="sm"
                      className="rounded-xl bg-white/10 backdrop-blur-xl border border-white/20 hover:bg-white/20 hover:border-white/40 text-white gap-2"
                      onClick={() => {
                        setActiveTab('subscribers');
                        requestAnimationFrame(() => {
                          document
                            .querySelector('[data-feed-nav-outer]')
                            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        });
                      }}
                    >
                      <Star className="w-4 h-4" />{_copy("copy.0cc60490a82f", { defaultValue: "Subscribe now" })}</Button>
                  )}
                  {isSubscribed && (
                    <Button 
                      size="sm" 
                      variant="outline"
                      className="gap-2 cursor-default"
                      disabled
                    >
                      <Star className="w-4 h-4" />{_copy("copy.25c4797cdc7f", { defaultValue: "Subscribed" })}</Button>
                  )}
                </>
              )}
              {!isViewingOwnProfile && !isBlocked && canStartDirectMessage && (
                <Button
                  variant="glass"
                  size="icon"
                  className="rounded-xl h-9 w-9"
                  onClick={openDirectMessage}
                  aria-label={t('messages.message', 'Message')}
                >
                  <MessageSquare className="w-4 h-4" />
                </Button>
              )}
              {!isViewingOwnProfile && readContactEmail(profile.customs as Record<string, unknown> | undefined) && (
                <Button
                  asChild
                  variant="glass"
                  size="icon"
                  className="rounded-xl h-9 w-9"
                >
                  <a
                    href={`mailto:${readContactEmail(profile.customs as Record<string, unknown> | undefined)}`}
                    aria-label={t('accountType.contact', 'Contact')}
                    title={t('accountType.contact', 'Contact')}
                  >
                    {media ? <MessageSquare className="w-4 h-4" /> : <Mail className="w-4 h-4" />}
                  </a>
                </Button>
              )}
              <Drawer open={shareSheetOpen} onOpenChange={(open) => {
                if (!isAuthenticated && open) {
                  setLoginModalOpen(true);
                  return;
                }
                setShareSheetOpen(open);
              }}>
                <DrawerTrigger asChild>
                  <Button 
                    variant="glass" 
                    size="icon" 
                    className="rounded-xl h-9 w-9"
                    aria-label={t('profile.options')}
                    title={t('profile.options')}
                    data-profile-options
                  >
                    {media ? <MoreVertical className="w-4 h-4" /> : <EllipsisVertical className="w-4 h-4" />}
                  </Button>
                </DrawerTrigger>
                {/* pt-7 keeps the first row 8px under the corner close button. */}
                <DrawerContent column glass hideHandle={false} className="px-4 pt-7 pb-8">
                  <DrawerHeader className="sr-only">
                    <DrawerTitle>{t('profile.options')}</DrawerTitle>
                  </DrawerHeader>
                  <ShareOptions />
                </DrawerContent>
              </Drawer>
            </div>
        </div>

        {/* Profile Info */}
        <div data-profile-body>
          <div data-profile-name className="flex flex-col">
            {/* The name owns the full width and may take two lines. Social
                links used to share this row, so a long name was cut or
                crushed beside them; they now sit as small icons at the
                bottom of the header. The badge stays glued to the last word. */}
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 mt-1">
              <span className="min-w-0 inline-flex items-baseline gap-1">
                <h2 data-profile-identity className="text-2xl font-bold leading-8 text-white break-words line-clamp-2 [text-wrap:balance]">
                  {nameHead && <span>{nameHead}</span>}
                  <span className="inline-flex max-w-full items-center align-baseline whitespace-nowrap">
                    <span className="min-w-0 truncate">{nameTail}</span>
                    {/* The ceremony flies the badge out of this slot and back
                        into it, so it needs an element to measure. */}
                    <span data-inline-name-badges className="inline-flex shrink-0 items-center">
                      {gluedBadges.map((id, i) => nameBadge(id, i === 0 ? 'ml-1' : 'ml-1.5'))}
                    </span>
                  </span>
                </h2>
              </span>
              {/* The owner's own order (Settings > Badge Museum > Arrange
                  badges): the icon badges at its start ride on the last word
                  above, the rest follow here. */}
              {looseBadges.map((id) => (
                <span key={id} className="inline-flex h-8 flex-none items-center self-end">{nameBadge(id)}</span>
              ))}
              {showBadgeChips && (
                // Gone NEW_MEMBER_WINDOW_DAYS after signup, and immediately if
                // they switch it off in Settings › Privacy.
                <NewMemberChip address={profile.walletAddress} />
              )}
            </div>
            <div data-profile-handle-row className="flex flex-wrap items-center gap-x-2 gap-y-1">
              {badgeLayout.under.map((id) => nameBadge(id))}
              {!!profile.handle && (
                <button
                  onClick={() => {
                    const username = profile.handle.replace('@', '');
                    navigator.clipboard.writeText(viewerShareUrl(`https://riftn.com/${username}`));
                    trackShare('copy_link', { kind: 'profile' });
                    toast.success(_copy("copy.04a12cab619d", { defaultValue: "Link copied" }));
                  }}
                  className="min-w-0 max-w-full truncate text-zinc-500 text-lg hover:text-zinc-300 transition-colors"
                >
                  {profile.handle}
                </button>
              )}
              {!profile.handle && !isViewingOwnProfile && profile.walletAddress && (
                // Nobody has claimed this wallet: its address is all there is to go by.
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(profile.walletAddress!);
                    toast.success(_copy("copy.b00057d60b08", { defaultValue: "Address copied" }));
                  }}
                  data-profile-address
                  className="flex max-w-full items-center gap-1.5 text-start text-xs text-zinc-400 transition-colors [@media(hover:hover)]:hover:text-zinc-300"
                >
                  <span dir="ltr" className="min-w-0 break-all">{profile.walletAddress}</span>
                  <Copy className="h-3.5 w-3.5 shrink-0" />
                </button>
              )}
              {profile.verified && <VerifiedBadge className="self-center" />}
              {showDetails && profile.ensName && (
                /* Beside the handle, never instead of it: the username is what
                   this account is called, while the .eth name is a claim on
                   something that can be sold or left to expire. Copying gives
                   the .eth URL because that is the one worth showing off. */
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(viewerShareUrl(`https://riftn.com/${profile.ensName}`));
                    trackShare('copy_link', { kind: 'profile' });
                    toast.success(_copy("copy.0877581001b8", { defaultValue: "Link copied" }));
                  }}
                  title={_copy("copy.9f8fb573515e", { defaultValue: "Verified ENS name: riftn.com/{{value1}}", value1: profile.ensName })}
                  className="rounded-md bg-zinc-800/60 px-2 py-0.5 text-xs text-zinc-300 transition-colors hover:bg-zinc-700/50 hover:text-white"
                >
                  {profile.ensName}
                </button>
              )}
              {colourful && walletButton}
              {!isViewingOwnProfile && apiProfile?.followsYou && (
                <span className="text-xs text-zinc-400">{_copy("copy.3457098e7042", { defaultValue: "Follows you" })}</span>
              )}
            </div>
          </div>
          
          {showDetails && !stage && !colourful && walletButton}
          
          {!stage && bio}
          {showDetails && !stage && aboutTop}
          
          

          {/* Followers/Following */}
          {(!hideFollowerCounts || isViewingOwnProfile) ? (
            <div data-profile-counts className={cn("flex flex-wrap items-center gap-y-2 mt-3", colourful ? "gap-x-3" : "gap-x-4")}>
              {stage ? <>{followersLink}{followingLink}</> : <>{followingLink}{followersLink}</>}
              {/* Riftn followers plus the counts of the creator's linked
                  socials (verified, else entered in the app). Absent until
                  one carries a count. */}
              {media && apiProfile?.likesReceived != null && (
                <div>
                  <span className="font-bold text-white">{formatCount(apiProfile.likesReceived)}</span>
                  <span className="text-zinc-500 ml-1">{countWord(t('profile.tabs.likes'), apiProfile.likesReceived)}</span>
                </div>
              )}
              {showDetails && <TotalReachPill wallet={apiProfile?.walletAddress ?? profile.walletAddress} followers={profile.followers} customs={profile.customs} />}
              {/* Colourful: the joined date joins the counts as one slim line (still plain text). */}
              {colourful && <span className="text-[13px] text-zinc-500"><JoinedInfo date={profile.joinedDate} /></span>}
            </div>
          ) : null}

          {stage ? <div data-profile-bio-row>{!(wideStage && expanded) && bio}{expandButton}</div> : media && expandButton}
          {showDetails && !stage && aboutBottom}
          {profile.walletAddress && <StoryHighlights key={`highlights-${profile.walletAddress}`} profileAddress={profile.walletAddress} />}
        </div>
      </div>

      {stage && expanded && (
        <div data-profile-more>
          {wideStage && bio}
          {!colourful && walletButton}
          {aboutTop}
          {aboutBottom}
        </div>
      )}

      {featuredCommunity && (
        <PinnedCommunityStrip
          community={featuredCommunity}
          onOpen={() => navigate(`/app/communities/${featuredCommunity.slug}`)}
          onManagePins={isViewingOwnProfile ? () => setPinPickerOpen(true) : undefined}
          onMore={hasMorePins ? () => setPinMoreOpen(true) : undefined}
        />
      )}


    </div>
  );
}
