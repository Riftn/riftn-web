import { useHomePostFilter } from '@/hooks/use-home-post-filter';
/**
 * LiveNowBar - One thin row at the top of the home feed for everyone who is
 * live right now: Stage hosts and people livestreaming, side by side.
 *
 * Stacked rippling faces, people you follow first. With one person live the
 * row names their room and a tap goes straight in; with more it reads
 * "Live now" and a tap opens a sheet listing every Stage and stream.
 */

import { LiveDot } from '@/components/app/live/LiveDot';
import { BrandIcon } from '@/components/app/war/WarHudIcon';
import Video from "@/components/ui/cut-icons/video";

import { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { isHomeFeedRoute } from '@/lib/home-routes';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { LiveRipple } from '@/components/app/LiveRipple';
import { useAuth } from '@/contexts/AuthContext';
import { useStage, useLiveSpaces } from '@/contexts/StageContext';
import { useDeHubLive, DEFAULT_DEHUB_LIVE_QUERY_OPTIONS, mapApiLiveStreamToLocal, watchingNowOf } from '@/hooks/use-dehub-feed';
import { formatViews } from '@/lib/feed-utils';
import { getFollowList } from '@/lib/api/dehub';
import { buildAvatarUrl, buildAvatarCdnFallbackUrl } from '@/lib/media-url';

import '@/styles/live-now-glass.css';
import { BadgedName } from '@/components/app/BadgedName';
import type { BadgeLock } from '@/lib/staking-badges';
import { parseBadgeLock } from '@/lib/staking-badges';
import stagesMicIcon from '@/assets/icons/stages-mic-icon.webp';
import type { SpaceParticipant } from '@/types/audio-spaces.types';
import { personName, personHandle } from '@/lib/person-name';

/** One Stage or stream in the row and the sheet. */
export interface LiveNowItem {
  kind: 'stage' | 'stream';
  id: string;
  /** The live's post number: its chat, hearts and tips all hang on this, not on `id`. */
  tokenId?: number;
  title: string;
  wallet: string;
  username: string | null;
  /** Stored avatar path for a Stage host, a ready URL for a streamer. */
  avatar: string | null;
  /** Listeners + speakers for a Stage, viewers for a stream (already formatted). */
  count: string;
  /** Someone you follow hosts it, streams it, or is in it. */
  followed: boolean;
  /** When it went on air, so the shelf can put the newest first. */
  at?: string | null;
  size: number;
  /** A frame of the broadcast when the stream has one; Stages never do. */
  cover?: string | null;
  /** Name shown before the badge; the handle when there is none. */
  displayName?: string | null;
  /** Staking badge, when the payload carries it (streams). Stages look it up by wallet. */
  badgeBalance?: number | null;
  hideBadgeAndBalance?: boolean;
  badgeLock?: BadgeLock | null;
  /** Views of the associated post (streams only). */
  views?: number;
  /** HLS ladder of an on-air stream, for playing it in the Moments viewer. */
  playbackUrls?: string[];
}

/**
 * Everyone live right now, people you follow first, and how to open one.
 * Shared by this row and the story shelf, which shows each one as a tile.
 */
export function useLiveNowItems(): { items: LiveNowItem[]; open: (item: LiveNowItem) => void; loading: boolean } {
  const { walletAddress, isAuthenticated } = useAuth();
  const { openModal, joinSpace } = useStage();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // HomeFeed is kept mounted forever by PersistentPageCache, so the
  // participants poll runs only while home is actually on screen.
  const { pathname } = useLocation();
  const isHomeActive = isHomeFeedRoute(pathname);

  const { data: followingData } = useQuery({
    queryKey: ['following-list-for-stages', walletAddress],
    queryFn: async () => {
      if (!walletAddress) return [];
      const { items } = await getFollowList(walletAddress, 'following', { limit: 3000 });
      return items.map(i => i.address?.toLowerCase()).filter(Boolean) as string[];
    },
    enabled: !!walletAddress && isAuthenticated,
    staleTime: 2 * 60 * 1000,
  });

  // Live stages from StageProvider's single fetch + realtime channel; live
  // streams from the same /api/live query the Live tab and home carousel use.
  const liveStages = useLiveSpaces();
  const publicPost = useHomePostFilter();
  const { data: liveData, isLoading: liveLoading } = useDeHubLive(DEFAULT_DEHUB_LIVE_QUERY_OPTIONS);

  const stageIds = liveStages.map(s => s.id);
  const { data: allParticipants = [] } = useQuery({
    queryKey: ['stage-participants-for-bar', stageIds],
    queryFn: async () => {
      if (stageIds.length === 0) return [];
      const { data } = await supabase
        .from('space_participants')
        .select('*')
        .in('space_id', stageIds)
        .is('left_at', null);
      return (data as SpaceParticipant[]) || [];
    },
    enabled: stageIds.length > 0 && !!followingData?.length,
    refetchInterval: isHomeActive ? 15_000 : false,
    staleTime: 10_000,
  });

  const items = useMemo(() => {
    const following = new Set(followingData ?? []);
    const me = walletAddress?.toLowerCase();
    const isFollowed = (addr?: string | null) => !!addr && addr.toLowerCase() !== me && following.has(addr.toLowerCase());
    const stagesWithFriends = new Set(
      allParticipants.filter(p => isFollowed(p.wallet_address)).map(p => p.space_id),
    );

    const list: LiveNowItem[] = liveStages.map(stage => {
      const size = (stage.speaker_count || 1) + (stage.listener_count || 0);
      return {
        kind: 'stage',
        id: String(stage.id),
        title: stage.title,
        at: stage.started_at || stage.created_at || null,
        wallet: stage.host_wallet_address,
        username: stage.host_username,
        avatar: stage.host_avatar,
        count: formatViews(size).replace(' views', ''),
        followed: isFollowed(stage.host_wallet_address) || stagesWithFriends.has(stage.id),
        size,
      };
    });

    const seen = new Set<string>();
    (liveData?.pages ?? []).forEach(page => {
      (page.data || []).forEach((raw, index) => {
        if (!publicPost(raw)) return;
        const stream = mapApiLiveStreamToLocal(raw, index);
        const id = String(stream.id);
        if (!stream.isLive || seen.has(id)) return;
        seen.add(id);
        const watching = watchingNowOf(raw);
        list.push({
          kind: 'stream',
          id,
          tokenId: Number((raw as { tokenId?: unknown }).tokenId) || undefined,
          title: stream.title,
          at: raw.startedAt || raw.createdAt || null,
          wallet: String(stream.creatorId ?? ''),
          username: stream.creatorUsername ?? null,
          avatar: stream.avatar || null,
          count: stream.watching ?? '',
          followed: isFollowed(stream.creatorId),
          size: watching ?? 0,
          cover: stream.thumbnail || null,
          displayName: (raw as any).account?.displayName || null,
          hideBadgeAndBalance: (raw as any).account?.hideBadgeAndBalance,
          badgeBalance: stream.creatorBadgeBalance ?? null,
          badgeLock: (raw as any).account?.hideBadgeAndBalance ? null : parseBadgeLock((raw as any).account?.badgeLock),
          views: raw.postViews,
          playbackUrls: (stream.playbackUrls || [stream.playbackUrl]).filter((url): url is string => !!url),
        });
      });
    });

    // People you follow first, then the busiest.
    return list.sort((a, b) => Number(b.followed) - Number(a.followed) || b.size - a.size);
  }, [publicPost, liveStages, liveData, allParticipants, followingData, walletAddress]);

  const open = (item: LiveNowItem) => {
    if (item.kind === 'stage') {
      // Join the room that was actually tapped, not a generic browse list.
      openModal('live');
      joinSpace(item.id);
    } else {
      // The tile may be a live that has just ended: ask again so it is gone
      // from the row on the way back (Requests f76574ab).
      void queryClient.invalidateQueries({ queryKey: ['dehub-live'] });
      navigate(`/app/post/${item.id}`, { state: { fromFeed: true, liveRoom: true } });
    }
  };

  return { items, open, loading: liveLoading };
}

export function LiveNowBar() {
  const { t } = useTranslation();
  const [sheetOpen, setSheetOpen] = useState(false);
  const { items, open: openItem } = useLiveNowItems();
  const open = (item: LiveNowItem) => {
    setSheetOpen(false);
    openItem(item);
  };

  if (items.length === 0) return null;

  return (
    <>
      <LiveNowRow items={items} onOpen={open} onSeeAll={() => setSheetOpen(true)} />
      {items.length > 1 && (
        <Drawer open={sheetOpen} onOpenChange={setSheetOpen}>
          <DrawerContent scrollable column glass className="px-4 pb-6">
            <DrawerHeader className="px-0 pb-3">
              <DrawerTitle className="text-white text-lg flex items-center gap-2">
                <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" />
                {t('stages.liveNow', { defaultValue: 'Live now' })}
              </DrawerTitle>
            </DrawerHeader>
            <LiveNowList items={items} onOpen={open} />
          </DrawerContent>
        </Drawer>
      )}
    </>
  );
}

/**
 * The single row. Exported so the state gallery can draw it without data.
 *
 * Frosted glass over the broadcast itself: the live picture (or the host's
 * face when there is no picture) sits blurred behind the row, a small still
 * on the left carries the face on its corner, and one soft dot breathes by
 * the count. No ping, no red rings.
 */
export function LiveNowRow({ items, onOpen, onSeeAll }: { items: LiveNowItem[]; onOpen: (item: LiveNowItem) => void; onSeeAll: () => void }) {
  const { t } = useTranslation();
  const single = items.length === 1 ? items[0] : null;
  const named = items.slice(0, 2);
  const rest = items.length - named.length;
  const backdrop = items.slice(0, 3);

  return (
    <div className="flex flex-col gap-2 mb-2">
      <button
        type="button"
        data-live-now-bar
        onClick={() => (single ? onOpen(single) : onSeeAll())}
        className="relative isolate w-full flex items-center gap-3 px-3 py-2 min-h-[52px] rounded-2xl overflow-hidden border border-white/[0.1] text-left group"
      >
        <span data-live-now-glass aria-hidden>
          {backdrop.map(item => (
            <span key={`${item.kind}-${item.id}`} style={{ backgroundImage: cssUrl(pictureOf(item)) }} />
          ))}
        </span>
        <span data-live-now-veil aria-hidden />

        {single ? (
          <LiveStill item={single} />
        ) : (
          <span data-live-now-fan className="relative shrink-0 w-[70px] h-9">
            {items.slice(0, 3).reverse().map(item => (
              <LiveStill key={`${item.kind}-${item.id}`} item={item} small />
            ))}
          </span>
        )}

        <div className="relative flex-1 min-w-0">
          <p className="text-[13px] text-white/95 font-semibold truncate">
            {single ? single.title : t('stages.liveNow', { defaultValue: 'Live now' })}
          </p>
          <div className="flex items-baseline gap-1 min-w-0 text-[11.5px] text-white/60 whitespace-nowrap overflow-hidden">
            {single ? (
              <>
                {single.kind === 'stage' && <span className="shrink-0">{t('stages.hostedBy', { defaultValue: 'Hosted by' })}</span>}
                <NameWithBadge item={single} className="text-white/85 font-medium" />
                {single.displayName && <span className="truncate min-w-0 text-white/50">{handleOf(single)}</span>}
              </>
            ) : (
              <>
                {named.map((item, i) => (
                  <span key={`${item.kind}-${item.id}`} className="inline-flex items-baseline min-w-0">
                    <NameWithBadge item={item} className="text-white/80" />
                    {i < named.length - 1 && <span>,</span>}
                  </span>
                ))}
                {rest > 0 && <span className="shrink-0">+{rest}</span>}
              </>
            )}
          </div>
        </div>

        <span className="relative flex items-center gap-1.5 shrink-0 text-[11.5px] font-semibold text-white/85">
          <span data-live-now-dot aria-hidden />
          {single ? (
            single.count ? (
              single.kind === 'stage'
                ? t('liveAudience.hereCount', { formatted: single.count, defaultValue: '{{formatted}} here' })
                : t('liveAudience.watchingCount', { formatted: single.count, defaultValue: '{{formatted}} watching' })
            ) : (
              t('stages.liveBadge', { defaultValue: 'LIVE' })
            )
          ) : (
            <>{t('stages.seeAll', { defaultValue: 'See all' })} ›</>
          )}
        </span>
      </button>
    </div>
  );
}

/** Small 16:9 frame: the broadcast still with the face on its corner, or the face alone in soft focus. */
function LiveStill({ item, small = false }: { item: LiveNowItem; small?: boolean }) {
  const [broken, setBroken] = useState(false);
  const cover = !broken ? item.cover : null;
  return (
    <span data-live-now-still={small ? 'fan' : 'single'} className="relative shrink-0">
      {cover ? (
        <img src={cover} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} data-live-now-frame />
      ) : (
        <span data-live-now-frame data-live-now-faceframe style={{ backgroundImage: cssUrl(faceUrlOf(item)) }}>
          {!small && <LiveFace item={item} className="w-6 h-6 rounded-md" />}
        </span>
      )}
      {cover && !small && (
        <span data-live-now-corner>
          <LiveFace item={item} className="w-5 h-5 rounded-md" />
        </span>
      )}
    </span>
  );
}

function cssUrl(url: string | undefined): string | undefined {
  return url ? `url("${url.replace(/"/g, '%22')}")` : undefined;
}

/** What the glass shows: the broadcast when there is a picture, else the host's face. */
export function pictureOf(item: LiveNowItem): string | undefined {
  return item.cover || faceUrlOf(item);
}

export function faceUrlOf(item: LiveNowItem): string | undefined {
  if (item.kind === 'stage') {
    return (item.avatar ? buildAvatarUrl(item.wallet, item.avatar) : undefined) || buildAvatarCdnFallbackUrl(item.wallet, item.avatar ?? undefined) || undefined;
  }
  return item.avatar || undefined;
}

/** The sheet's list: every Stage and stream, one row each. */
export function LiveNowList({ items, onOpen }: { items: LiveNowItem[]; onOpen: (item: LiveNowItem) => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-2">
      {items.map(item => (
        <button
          key={`${item.kind}-${item.id}`}
          type="button"
          data-live-now-item={item.kind}
          onClick={() => onOpen(item)}
          className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.08] hover:bg-white/[0.08] transition-all"
        >
          {item.kind === 'stage' ? (
            <BrandIcon src={stagesMicIcon} alt="" className="w-5 h-5 object-contain shrink-0" />
          ) : (
            <Video className="w-5 h-5 shrink-0 text-white/80" />
          )}
          <LiveRipple live size="sm" className="rounded-avatar">
            <LiveFace item={item} className="w-8 h-8" />
          </LiveRipple>
          <div className="flex-1 min-w-0 text-left">
            <p className="text-[13px] font-medium text-white/90 truncate">{item.title}</p>
            <div className="flex items-baseline gap-1 min-w-0 text-[11px] text-white/50 whitespace-nowrap overflow-hidden">
              {item.kind === 'stage' && <span className="shrink-0">{t('stages.hostedBy', { defaultValue: 'Hosted by' })}</span>}
              <NameWithBadge item={item} className="text-white/75" />
              {item.displayName && <span className="truncate min-w-0">{handleOf(item)}</span>}
            </div>
          </div>
          <LiveCount item={item} />
        </button>
      ))}
    </div>
  );
}

/** Display name (or handle) with the person's staking badge right after it. */
function NameWithBadge({ item, className }: { item: LiveNowItem; className?: string }) {
  return (
    <BadgedName
      address={item.wallet}
      wrapperClassName={item.kind === 'stream' ? '[&>[data-badge-playing]]:-top-px' : undefined}
      badgeBalance={item.badgeBalance ?? undefined}
      badgeLock={item.badgeLock ?? undefined}
      lookupId={item.badgeBalance == null ? item.username || item.wallet : undefined}
      username={item.username}
      className={className}
    >
      {item.displayName || handleOf(item)}
    </BadgedName>
  );
}

function handleOf(item: LiveNowItem): string {
  return personHandle(item, personName(item));
}

/** LIVE, then who is in it in words: "8 watching" on a stream, "5 here" on a Stage. */
function LiveCount({ item }: { item: LiveNowItem }) {
  const { t } = useTranslation();
  return (
    <span className="flex items-center gap-1.5 shrink-0">
      <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-foreground">
        <LiveDot />
        {t('stages.liveBadge', { defaultValue: 'LIVE' })}
      </span>
      {item.count ? (
        <span className="text-[10px] text-white/50 whitespace-nowrap">
          {item.kind === 'stage'
            ? t('liveAudience.hereCount', { formatted: item.count, defaultValue: '{{formatted}} here' })
            : t('liveAudience.watchingCount', { formatted: item.count, defaultValue: '{{formatted}} watching' })}
        </span>
      ) : null}
    </span>
  );
}

function LiveFace({ item, className = 'w-6 h-6' }: { item: LiveNowItem; className?: string }) {
  // Stage hosts carry a stored path (Cloudflare-resized first, then the CDN
  // object); streamers already arrive as a full URL.
  const [failed, setFailed] = useState(false);
  const stored = item.kind === 'stage';
  const resolved = stored ? (item.avatar ? buildAvatarUrl(item.wallet, item.avatar) : undefined) : item.avatar || undefined;
  const fallback = stored ? buildAvatarCdnFallbackUrl(item.wallet, item.avatar ?? undefined) : undefined;
  const src = failed ? fallback : resolved || fallback;

  return (
    <Avatar className={`${className} border border-black/40`}>
      {src && <AvatarImage src={src} onError={() => setFailed(true)} />}
      <AvatarFallback className="bg-white/10 text-white text-[9px]">
        {(item.username || item.wallet || '?')[0]?.toUpperCase()}
      </AvatarFallback>
    </Avatar>
  );
}
