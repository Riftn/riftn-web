import { useNextPageAhead } from '@/hooks/use-next-page-ahead';
import { useHomePostFilter } from '@/hooks/use-home-post-filter';
import { spaceMusicArtists } from './spaceMusicArtists';
import { CardFrost } from '@/components/app/feeds/CardFrost';
import { WindowedFeedItem } from '@/components/app/feeds/WindowedFeedItem';
import { useHoldFeedPlace } from '@/hooks/use-hold-feed-place';
import { estimatePhoneRow, isPhoneFeed } from '@/lib/feed-row-estimate';
import '@/components/app/audio/audio-studio.css';
import { translateCopy as _translateCopy } from '@/i18n/copy';
import { useTranslation, useTranslation as _useCopy } from 'react-i18next';
import { useAppTheme } from '@/contexts/ThemeContext';
/**
 * Music Feed Component
 * ====================
 * Displays music/audio uploads, music videos, and radio in the main feed.
 * 
 * @module components/app/feeds/MusicFeed
 */

import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';
import { useCallback, useContext, useState, useMemo, useRef, useEffect, lazy, Suspense } from 'react';
import { useDragTabIndicator } from '@/hooks/use-drag-tab-indicator';
import { Disc3, Mic2 } from "lucide-react";
import Music from "@/components/ui/cut-icons/music";
import Radio from "@/components/ui/cut-icons/live";

import Play from "@/components/ui/cut-icons/play";

import { AppState } from '@/components/app/AppState';
import { AnimatePresence, motion } from 'framer-motion';

import { useTabIndicator } from '@/hooks/use-tab-indicator';
import { GlassIndicator } from '@/components/app/feeds/GlassIndicator';
import stagesMicIcon from '@/assets/icons/stages-mic-icon.webp';
import { MusicVideoCardSkeleton } from '@/components/app/feeds/FeedSkeletons';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { cn } from '@/lib/utils';
import { FadeRow } from '@/components/ui/fade-row';
import { FeedSearchResults } from '@/components/app/feeds/FeedSearchResults';
// Direct, not through the radio barrel: that barrel also re-exports the
// fullscreen visualizer, so importing one component through it pulled the whole
// canvas visualizer module onto the boot path.
import { RadioSection } from '@/components/app/radio/RadioSection';
import { StagesChart } from '@/components/app/music/StagesCarousel';
import { TalksChart } from '@/components/app/music/TalksChart';
import { isTalk } from '@/lib/music-talks';
import { ChartDesk, type ChartDeskRow } from '@/components/app/music/ChartDesk';
import { useChartSearch } from '@/hooks/use-chart-search';
import { ImmersiveMusic } from '@/components/app/music/ImmersiveMusic';
import { useIsMobile } from '@/hooks/use-mobile';
import { openStageModal, useLiveSpaces, useScheduledSpaces } from '@/contexts/StageContext';

import { RadioStage } from '@/components/app/music/RadioStage';
import { RadioFavoritesRow } from '@/components/app/radio/RadioFavorites';
import { getCustomLogo } from '@/components/app/radio/radio-logos';
import { useRadioPlayer } from '@/hooks/use-radio-player';
import { VideoCard } from '@/components/app/cards/VideoCard';
import { searchNFTs, getBlockList, type DeHubNFT } from '@/lib/api/dehub';
import { isBlockedCreator, mapNFTToVideoItem } from '@/lib/music-feed-items';
import { resolveLikeCount, resolveViewCount } from '@/lib/engagement';
import { fetchMusicVideoChart, MUSIC_VIDEO_CHART_SORTS, type MusicVideoChartSort } from '@/lib/music-video-chart';
import { getPrimaryTags, getTopStations } from '@/lib/api/radio-browser';
import { searchAudioUploads, searchMusicVideos, searchRadio } from '@/lib/music-search';
import { getCuratedCarouselStations, type RadioStation } from '@/lib/api/radio-browser';
import { useAuth } from '@/contexts/AuthContext';
import type { VideoItem } from '@/types/feed.types';
import { usePersistedFeedFilter } from '@/hooks/use-persisted-feed-filter';

import { formatCount } from '@/lib/format-count';
import { PageBody, PageIsland, PageTabs } from '@/components/app/page-kit/PageKit';
import { FeedViewFilterRow } from '@/components/app/feeds/FeedViewFilterRow';
import { useFeedViewMode, type FeedViewMode } from '@/lib/feed-view-mode';
import { MusicVideoModeSwitch } from '@/components/app/music/MusicVideoModeSwitch';
import { LoadFailed } from '@/components/app/LoadFailed';

const FeedListCard = lazy(() => import('@/components/app/feeds/FeedListCard').then((m) => ({ default: m.FeedListCard })));
const ProfileMixedGrid = lazy(() => import('@/components/app/profile/ProfileMixedGrid').then((m) => ({ default: m.ProfileMixedGrid })));
// ============================================================================
// TYPES
// ============================================================================

type MusicSubTab = 'all' | 'talks' | 'tracks' | 'videos' | 'radio' | 'stages';

const MUSIC_SUB_TABS: { icon?: typeof Music; customIcon?: string; label: string; value: MusicSubTab }[] = [
  { icon: Music, get label() { return _translateCopy("copy.a52ace420f21", { defaultValue: "All" }); }, value: 'all' },
  { icon: Mic2, get label() { return _translateCopy("music.talks", { defaultValue: "Talks" }); }, value: 'talks' },
  { icon: Disc3, get label() { return _translateCopy("copy.88980154513d", { defaultValue: "Tracks" }); }, value: 'tracks' },
  { icon: Play, get label() { return _translateCopy("copy.c9a9639463c2", { defaultValue: "Videos" }); }, value: 'videos' },
  { icon: Radio, get label() { return _translateCopy("copy.2a7dfeb2f2b0", { defaultValue: "Radio" }); }, value: 'radio' },
  { customIcon: stagesMicIcon, get label() { return _translateCopy("copy.3a17aa4e4abb", { defaultValue: "Stages" }); }, value: 'stages' },
];

const MUSIC_SUB_TAB_VALUES = MUSIC_SUB_TABS.map(tab => tab.value);

const VIDEOS_PAGE_SIZE = 10; // Page size for videos tab - small for fast initial load
// Page size for the "All" tab carousels. Only CAROUSEL_INITIAL_VISIBLE items
// render up front and the rest are revealed on horizontal scroll, so fetching
// 50 rows per carousel only cost mount latency.
const CAROUSEL_PAGE_SIZE = 12;
const IMMERSIVE_SONGS = 50;

// ============================================================================
// HELPERS
// ============================================================================

// ============================================================================
// SUB-COMPONENTS
// ============================================================================

function EmptyState({ type }: { type: string }) {
  const { t: _copy } = _useCopy();
  return (
    <AppState
      icon="audio"
      title={type === 'tracks'
        ? _copy("copy.367c65fc9b46", { defaultValue: "No tracks yet" })
        : type === 'music videos'
          ? _copy("copy.26be785e21b7", { defaultValue: "No music videos yet" })
          : type === 'podcasts'
            ? _copy("copy.729584c56940", { defaultValue: "No podcasts yet" })
            : _copy("copy.7ccec0972ee2", { defaultValue: "No music content yet" })}
      size="section"
    />
  );
}

function SectionHeader({ icon: Icon, title }: {
  icon: typeof Music;
  title: string;
}) {
  return (
    <div className="flex items-center justify-between mb-3">
      <h3 className="font-bold text-white flex items-center gap-2 text-lg">
        <Icon className="w-5 h-5" />
        {title}
      </h3>
    </div>
  );
}

type AudioChartSort = 'trending' | 'popular' | 'new';
type RadioChartSort = 'picks' | 'played' | 'voted' | 'trending';
// The radio chart ranks the top-voted stations the directory reports.
const RADIO_CHART_SIZE = 30;

function videoRows(items: VideoItem[], withViews: boolean): ChartDeskRow[] {
  return items.map(item => ({
    id: item.id,
    artist: item.creatorId || item.creatorUsername,
    title: item.title,
    subtitle: withViews && item.views ? `${item.channel} · ${formatCount(item.views)}` : item.channel,
    thumb: item.thumbnail,
    trailing: item.duration,
  }));
}

function AudioChart({ items, isLoading, onRetry, sort, onSort, full }: { full?: boolean; items: VideoItem[]; isLoading: boolean; onRetry?: () => unknown; sort: AudioChartSort; onSort: (sort: AudioChartSort) => void }) {
  const { t: _copy } = _useCopy();
  const scroller = useAppTheme().theme === 'scroller';
  const [search, setSearch] = useState('');
  const found = useChartSearch('audio', search, searchAudioUploads);
  const find = (id: string) => items.find(i => i.id === id) || found.items.find(i => i.id === id);
  return (
    <ChartDesk
      compact
      minimise
      full={full}
      searchLabel={_copy("copy.302b4ce5c73d", { defaultValue: "Audio uploads" })}
      header={<SectionHeader icon={Disc3} title={_copy("copy.302b4ce5c73d", { defaultValue: "Audio uploads" })} />}
      sorts={[
        { value: 'trending', label: _copy('music.mostPlayed', { defaultValue: 'Most played' }) },
        { value: 'popular', label: _copy('music.mostLiked', { defaultValue: 'Most liked' }) },
        { value: 'new', label: _copy('music.mostRecent', { defaultValue: 'Most recent' }) },
      ]}
      sort={sort}
      onSort={onSort}
      sortLabel={_copy('music.chartOrder', { defaultValue: 'Audio chart order' })}
      rows={videoRows(items, false)}
      thumbs={scroller ? 'square' : undefined}
      isLoading={isLoading}
      onRetry={onRetry}
      empty={{ icon: 'audio', title: _copy("copy.cccec0619e2d", { defaultValue: "No audio uploads yet" }) }}
      search={search}
      onSearchChange={setSearch}
      moreRows={videoRows(found.items, false)}
      isSearchingMore={found.isSearching}
      renderSelected={id => { const item = find(id); return item ? <VideoCard key={item.id} video={item} hideActions /> : null; }}
    />
  );
}

function MusicVideoChart({ items, isLoading, onRetry, sort, onSort }: { items: VideoItem[]; isLoading: boolean; onRetry?: () => unknown; sort: MusicVideoChartSort; onSort: (sort: MusicVideoChartSort) => void }) {
  const { t: _copy } = _useCopy();
  const [search, setSearch] = useState('');
  const found = useChartSearch('music-videos', search, searchMusicVideos);
  const find = (id: string) => items.find(i => i.id === id) || found.items.find(i => i.id === id);
  return (
    <ChartDesk
      compact
      searchLabel={_copy("copy.ab4d6796dbbe", { defaultValue: "Music videos" })}
      header={<SectionHeader icon={Play} title={_copy("copy.ab4d6796dbbe", { defaultValue: "Music videos" })} />}
      sorts={MUSIC_VIDEO_CHART_SORTS}
      sort={sort}
      onSort={onSort}
      sortLabel={_copy('music.videoChartOrder', { defaultValue: 'Music video chart order' })}
      rows={videoRows(items, true)}
      isLoading={isLoading}
      onRetry={onRetry}
      thumbs="wide"
      empty={{ icon: 'videos', title: _copy("copy.26be785e21b7", { defaultValue: "No music videos yet" }) }}
      search={search}
      onSearchChange={setSearch}
      moreRows={videoRows(found.items, true)}
      isSearchingMore={found.isSearching}
      renderSelected={id => { const item = find(id); return item ? <MusicVideoModeSwitch key={item.id} artwork={item.thumbnail}><VideoCard video={item} hideActions /></MusicVideoModeSwitch> : null; }}
    />
  );
}

function RadioChart({ picks, full }: { picks: RadioStation[]; full?: boolean }) {
  const { t: _copy } = _useCopy();
  const { currentStation, isPlaying, play } = useRadioPlayer();
  const [sort, setSort] = useState<RadioChartSort>('picks');
  const { data: top = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['radio-chart-top'],
    queryFn: () => getTopStations(RADIO_CHART_SIZE),
    enabled: sort !== 'picks',
    staleTime: 60 * 60 * 1000,
  });
  const [search, setSearch] = useState('');
  const found = useChartSearch('radio', search, searchRadio);
  const chartStations = useMemo(() => {
    if (sort === 'picks') return picks;
    const key = sort === 'played' ? 'clickcount' : sort === 'voted' ? 'votes' : 'clicktrend';
    return [...top].sort((a, b) => (b[key] || 0) - (a[key] || 0));
  }, [sort, picks, top]);
  // Skipping walks the list as shown, search matches from the directory included.
  const stations = useMemo(() => {
    if (!search.trim()) return chartStations;
    const seen = new Set(chartStations.map(s => s.stationuuid));
    return [...chartStations, ...found.items.filter(s => !seen.has(s.stationuuid))];
  }, [chartStations, found.items, search]);
  const stationRow = (station: RadioStation): ChartDeskRow => ({
    id: station.stationuuid,
    title: station.name,
    subtitle: [getPrimaryTags(station.tags).join(', '), station.countrycode].filter(Boolean).join(' · '),
    thumb: getCustomLogo(station.name) || station.favicon || undefined,
  });
  return (
    <ChartDesk
      full={full}
      searchLabel={_copy("copy.42ee912bff23", { defaultValue: "Radio stations" })}
      header={<SectionHeader icon={Radio} title={_copy("copy.42ee912bff23", { defaultValue: "Radio stations" })} />}
      sorts={[
        { value: 'picks', label: _copy('music.radioPicks', { defaultValue: 'Our picks' }) },
        { value: 'played', label: _copy('music.mostPlayed', { defaultValue: 'Most played' }) },
        { value: 'voted', label: _copy('music.mostVoted', { defaultValue: 'Most voted' }) },
        { value: 'trending', label: _copy('music.trending', { defaultValue: 'Trending' }) },
      ]}
      sort={sort}
      onSort={setSort}
      sortLabel={_copy('music.radioChartOrder', { defaultValue: 'Radio chart order' })}
      rows={chartStations.map(stationRow)}
      search={search}
      onSearchChange={setSearch}
      moreRows={found.items.map(stationRow)}
      isSearchingMore={found.isSearching}
      isLoading={sort === 'picks' ? picks.length === 0 : isLoading}
      onRetry={sort !== 'picks' && isError ? refetch : undefined}
      thumbs="square"
      empty={{ icon: 'audio', title: _copy('stages.noStationsAvailable', { defaultValue: 'No stations available right now.' }) }}
      renderSelected={(id, { next }) => {
        const index = stations.findIndex(s => s.stationuuid === id);
        if (index < 0) return null;
        const station = stations[index];
        // Skipping while this station plays moves the music along with the chart.
        const onNext = stations.length > 1 ? () => {
          if (isPlaying && currentStation?.stationuuid === station.stationuuid) play(stations[(index + 1) % stations.length]);
          next();
        } : undefined;
        return <RadioStage key={station.stationuuid} station={station} onNext={onNext} />;
      }}
    />
  );
}

// All Section with all subsections
function AllSection({
  radioStations,
  audioChart,
  videoChart,
  onOpenStages,
  stagesOn,
  wide = false,
}: {
  radioStations: RadioStation[];
  audioChart: React.ReactNode;
  videoChart: React.ReactNode;
  onOpenStages: () => void;
  /** A stage is live or coming up. */
  stagesOn: boolean;
  /** Wide feed: the four charts sit two by two across the width. */
  wide?: boolean;
}) {
  // Every chart shows its own placeholder under its real title, so the page
  // keeps its shape while the songs load.
  return (
    <div data-music-sections data-music-wide={wide ? '' : undefined} className={wide ? "space-y-7 pb-32 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-x-6 lg:gap-y-10 [&>*]:min-w-0" : "space-y-7 pb-32"}>
      {audioChart}
      {videoChart}
      <div>
        <RadioFavoritesRow className="pb-3" />
        <RadioChart picks={radioStations} />
      </div>
      {stagesOn && <StagesChart onOpenStages={onOpenStages} />}
    </div>
  );
}

// Music Videos Section - Full list with infinite scroll
function MusicVideosSection({ walletAddress, viewMode = 'posts' }: { walletAddress: string | null; viewMode?: FeedViewMode }) {
  
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isLoadingError,
    refetch,
  } = useInfiniteQuery({
    queryKey: ['music-videos-infinite', walletAddress],
    queryFn: async ({ pageParam = 1 }) => {
      const response = await searchNFTs({
        category: 'Music',
        postType: 'video',
        unit: VIDEOS_PAGE_SIZE,
        page: pageParam,
        sortMode: 'new',
      });
      // Filter out blocked creators
      const filteredData = (response.data || []).filter((nft: DeHubNFT) => !isBlockedCreator(nft));
      return {
        items: filteredData,
        nextPage: (response.data?.length ?? 0) >= VIDEOS_PAGE_SIZE ? pageParam + 1 : undefined,
      };
    },
    getNextPageParam: (lastPage) => lastPage.nextPage,
    initialPageParam: 1,
    staleTime: 5 * 60 * 1000,
  });

  const publicPost = useHomePostFilter();
  // Flatten pages to video items
  const videos = useMemo(() => {
    if (!data?.pages) return [];
    return data.pages.flatMap((page, pageIndex) =>
      spaceMusicArtists(page.items.filter(publicPost)).map((nft, index) => mapNFTToVideoItem(nft, pageIndex * VIDEOS_PAGE_SIZE + index))
    );
  }, [data, publicPost]);

  const holdPlace = useHoldFeedPlace();
  const loadMoreRef = useNextPageAhead({ hasNextPage, isFetchingNextPage, fetchNextPage, near: 200 });

  if (isLoading) {
    return (
      <div className="space-y-3 pb-32">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-xl border border-white/[0.12] bg-white/[0.03] backdrop-blur-[24px] p-3">
            <MusicVideoCardSkeleton />
          </div>
        ))}
      </div>
    );
  }

  if (isLoadingError && videos.length === 0) return <LoadFailed icon="audio" size="section" onRetry={refetch} />;

  if (videos.length === 0) {
    return <EmptyState type="music videos" />;
  }

  const loadMore = (
    <div ref={loadMoreRef} className="h-10 flex items-center justify-center">
      {isFetchingNextPage && (
        <div className="w-6 h-6 border-2 border-zinc-600 border-t-white rounded-full animate-spin" />
      )}
    </div>
  );

  // Wide: the Videos tab's thumbnail grid. Grid: the profile grid's tiles.
  if (viewMode === 'grid') {
    return (
      <div data-feed-root className="pb-32">
        <Suspense fallback={null}>
          <div data-feed-view-grid="music" data-cols="3">
            <ProfileMixedGrid entries={videos.map((video) => ({ key: `video-${video.id}`, type: 'video' as const, data: video }))} />
          </div>
        </Suspense>
        {loadMore}
      </div>
    );
  }
  if (viewMode === 'list') {
    return (
      <div data-feed-root className="pb-32">
        <div data-feed-view-list-grid="">
          {videos.map((video, index) => (
            <WindowedFeedItem key={video.id} data-feed-list-item="" eager={index < 4} estimatedHeight={330} vanishOnDislike={video.id}>
              <Suspense fallback={<div className="aspect-video w-full" />}>
                <FeedListCard entry={{ type: 'video', data: video }} eager={index < 4} />
              </Suspense>
            </WindowedFeedItem>
          ))}
        </div>
        {loadMore}
      </div>
    );
  }

  return (
    <div ref={holdPlace} data-feed-root className="space-y-3 pb-32">
      {videos.map((video, index) => (
        <WindowedFeedItem
          key={video.id}
          data-feed-item
          className="rounded-xl border border-white/[0.12] bg-white/[0.03] backdrop-blur-[24px] p-3"
          eager={index < 3} estimatedHeight={isPhoneFeed() ? estimatePhoneRow({ type: 'video', data: video }) : 520}
          vanishOnDislike={video.id}
        >
          <CardFrost />
          <VideoCard video={video} />
        </WindowedFeedItem>
      ))}
      
      {/* Infinite scroll trigger */}
      <div ref={loadMoreRef} className="h-10 flex items-center justify-center">
        {isFetchingNextPage && (
          <div className="w-6 h-6 border-2 border-zinc-600 border-t-white rounded-full animate-spin" />
        )}
      </div>
    </div>
  );
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

interface MusicFeedProps {
  showFilters?: boolean;
  refreshKey?: number;
  /** Open on this sub-tab, e.g. /music?tab=radio from Home's radio "See all". Unknown values are ignored. */
  tab?: string | null;
  /** Changes on every arrival, so a second visit to the same ?tab= still applies. */
  tabRequest?: string;
  /** Words typed in the feed pill's search box: the feed shows search results under its filters. */
  searchQuery?: string;
}

export function MusicFeed({ showFilters = false, tab, tabRequest, searchQuery = '' }: MusicFeedProps) {
  const [savedSubTab, saveSubTab] = usePersistedFeedFilter<MusicSubTab>('music', 'subTab', 'all', MUSIC_SUB_TAB_VALUES);
  // Home remembers its filters. On the Music page, Videos belongs to one
  // visit, even when Back restores the same location key from the cache.
  const pageActive = useContext(CachedPageActiveContext);
  const [videoVisit, setVideoVisit] = useState<string>();
  const activeSubTab = savedSubTab === 'videos' && tabRequest !== videoVisit ? 'all' : savedSubTab;
  const setActiveSubTab = useCallback((value: MusicSubTab) => {
    setVideoVisit(value === 'videos' ? tabRequest : undefined);
    saveSubTab(value);
  }, [tabRequest, saveSubTab]);

  useEffect(() => {
    if (!pageActive || !tab) {
      setVideoVisit(undefined);
      return;
    }
    const requested = MUSIC_SUB_TAB_VALUES.find(value => value === tab);
    if (requested) setActiveSubTab(requested);
  }, [pageActive, tab, tabRequest, setActiveSubTab]);
  const [chartSort, setChartSort] = usePersistedFeedFilter<AudioChartSort>('music', 'chartSort', 'trending');
  const [videoChartSort, setVideoChartSort] = useState<MusicVideoChartSort>('views');
  const musicSubIsDraggingRef = useRef(false);
  const { layerRef: musicSubTabLayerRef, setRef: setMusicSubTabRef, rect: musicSubTabRect, onScroll: onMusicSubTabScroll } = useTabIndicator(activeSubTab, undefined, musicSubIsDraggingRef);

  const { walletAddress, isAuthenticated } = useAuth();
  const isPhone = useIsMobile();
  // The feed's View pick: Wide/Grid spread the charts and the videos across the width.
  const viewMode = useFeedViewMode();
  const { theme } = useAppTheme();
  const immersive = theme === 'immersive';
  // The Immersive chart lists every song it can; the other themes show a page.
  const songPage = immersive ? IMMERSIVE_SONGS : CAROUSEL_PAGE_SIZE;
  const { t } = useTranslation();

  // Fetch dynamic block list for authenticated users
  const { data: blockList } = useQuery({
    queryKey: ['block-list'],
    queryFn: getBlockList,
    enabled: isAuthenticated,
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });

  const blockedAddresses = useMemo(() => {
    if (!blockList?.length) return undefined;
    return new Set(blockList.map(u => u.address.toLowerCase()));
  }, [blockList]);

  // Fetch curated radio stations for carousel
  const { data: radioStations = [] } = useQuery({
    queryKey: ['radio-stations-curated'],
    queryFn: () => getCuratedCarouselStations(),
    // A fixed list of stations; there is nothing to refresh within a visit.
    staleTime: 60 * 60 * 1000,
  });


  // Fetch audio uploads for carousel (try both postType values)
  const { data: audioUploadsData, isLoading: isLoadingAudio, isLoadingError: audioFailed, refetch: refetchAudio } = useQuery({
    queryKey: ['music-audio-uploads', walletAddress, chartSort, songPage],
    queryFn: async () => {
      const none: { data: DeHubNFT[] } = { data: [] };
      const reads = await Promise.allSettled([
        searchNFTs({ postType: 'audio', unit: songPage, sortMode: chartSort }),
        searchNFTs({ postType: 'feed-audio', unit: songPage, sortMode: chartSort }),
      ]);
      // One type is enough for a chart. Neither is a failure, not an empty chart.
      if (reads.every(read => read.status === 'rejected')) throw (reads[0] as PromiseRejectedResult).reason;
      const [audioRes, feedAudioRes] = reads.map(read => (read.status === 'fulfilled' ? read.value : none));
      // Merge and dedupe by tokenId. Blocked creators are filtered on render.
      const seen = new Set<string | number>();
      const merged: DeHubNFT[] = [];
      for (const nft of [...(audioRes.data || []), ...(feedAudioRes.data || [])]) {
        const tid = nft.tokenId || nft.id || nft.token_id;
        if (seen.has(tid)) continue;
        seen.add(tid);
        merged.push(nft);
      }
      const items = merged.sort((a, b) => chartSort === 'trending'
        ? resolveViewCount(b) - resolveViewCount(a)
        : chartSort === 'popular' ? resolveLikeCount(b) - resolveLikeCount(a)
        : Date.parse(b.createdAt || b.created_at || '') - Date.parse(a.createdAt || a.created_at || ''));
      return { items };
    },
    staleTime: 5 * 60 * 1000,
  });

  // Finished stages are listed under Talks; All shows the ones on now or coming up.
  const liveStages = useLiveSpaces().length;
  const stagesOn = useScheduledSpaces().length + liveStages > 0;

  const publicPost = useHomePostFilter();
  const audioUploads = useMemo(() => {
    if (!audioUploadsData) return [];
    return audioUploadsData.items
      .filter(nft => publicPost(nft) && !isTalk(nft) && !isBlockedCreator(nft, blockedAddresses))
      .map((nft, index) => {
        const item = mapNFTToVideoItem(nft, index);
        return { ...item, isAudio: true, isLiked: nft.isLiked, isDisliked: nft.isDisliked, likeCount: resolveLikeCount(nft) };
      });
  }, [audioUploadsData, blockedAddresses, publicPost]);

  // Music video charts, ranked on the server.
  const { data: videoChartData, isLoading: isLoadingVideoChart, isLoadingError: videoChartFailed, refetch: refetchVideoChart } = useQuery({
    queryKey: ['music-video-chart', walletAddress, videoChartSort],
    queryFn: () => fetchMusicVideoChart(videoChartSort),
    staleTime: 5 * 60 * 1000,
  });

  const videoChart = useMemo(() => (videoChartData || [])
    .filter(nft => publicPost(nft) && !isBlockedCreator(nft, blockedAddresses))
    .map((nft, index) => mapNFTToVideoItem(nft, index)), [videoChartData, blockedAddresses, publicPost]);


  // Drag-to-swipe for music sub-tab indicator (must be before conditional returns)
  const musicSubTabPositions = useRef<Partial<Record<MusicSubTab, HTMLElement | null>>>({});

  const { isDragging: isMusicSubDragging, indicatorRef: musicSubIndicatorRef, handleDragStart: handleMusicSubDragStart, handleDragMove: handleMusicSubDragMove, handleDragEnd: handleMusicSubDragEnd } = useDragTabIndicator({
    tabRect: musicSubTabRect,
    tabLayerRef: musicSubTabLayerRef,
    tabButtonPositions: musicSubTabPositions,
    tabValues: MUSIC_SUB_TABS.map(t => t.value) as MusicSubTab[],
    activeTab: activeSubTab,
    onTabChange: setActiveSubTab,
    isDraggingRef: musicSubIsDraggingRef,
  });


  // Immersive: the turntable leads, with the charts and shelves around it.
  if (immersive && !searchQuery) {
    return (
      <ImmersiveMusic
        tab={activeSubTab}
        onTab={setActiveSubTab}
        tabs={MUSIC_SUB_TABS}
        songs={{ items: audioUploads, isLoading: isLoadingAudio, onRetry: audioFailed ? refetchAudio : undefined, sort: chartSort, onSort: setChartSort }}
        videos={{ items: videoChart, isLoading: isLoadingVideoChart, onRetry: videoChartFailed ? refetchVideoChart : undefined, sort: videoChartSort, onSort: setVideoChartSort }}
        stations={radioStations}
        radio={isPhone
          ? <section><RadioFavoritesRow className="pb-3" /><RadioChart full picks={radioStations} /></section>
          : <section><RadioSection showFilters={showFilters} /></section>}
        stages={<section><StagesChart full={activeSubTab === 'stages'} onOpenStages={() => openStageModal('browse')} /></section>}
        talks={<section><TalksChart full /></section>}
        stagesOn={stagesOn}
        moreVideos={<MusicVideosSection walletAddress={walletAddress} viewMode="list" />}
      />
    );
  }

  const renderContent = () => {
    switch (activeSubTab) {
      case 'all':
        return (
          <AllSection
            radioStations={radioStations}
            audioChart={<AudioChart items={audioUploads} isLoading={isLoadingAudio} onRetry={audioFailed ? refetchAudio : undefined} sort={chartSort} onSort={setChartSort} />}
            videoChart={<MusicVideoChart items={videoChart} isLoading={isLoadingVideoChart} onRetry={videoChartFailed ? refetchVideoChart : undefined} sort={videoChartSort} onSort={setVideoChartSort} />}
            onOpenStages={() => openStageModal('browse')}
            stagesOn={stagesOn}
            wide={viewMode !== 'posts'}
          />
        );
      case 'talks':
        return <div className="pb-32"><TalksChart full /></div>;
      case 'videos':
        return <MusicVideosSection walletAddress={walletAddress} viewMode={viewMode} />;
      case 'radio':
        return <RadioSection showFilters={showFilters} />;
      case 'stages':
        return (
          <div className="pb-32">
            <StagesChart full onOpenStages={() => openStageModal('browse')} />
          </div>
        );
      case 'tracks':
      default:
        return (
          <div className="pb-32">
            <AudioChart full items={audioUploads} isLoading={isLoadingAudio} onRetry={audioFailed ? refetchAudio : undefined} sort={chartSort} onSort={setChartSort} />
          </div>
        );
    }
  };

  // Scroller's Music page: a plain title and underlined tabs on one scroll.
  if (theme === 'scroller' && tabRequest) {
    return (
      <div data-scroller-music>
        <PageIsland title={t('feed.music')} tabs={
          <PageTabs<MusicSubTab> value={activeSubTab} onChange={setActiveSubTab}
            tabs={MUSIC_SUB_TABS.map(item => ({ id: item.value, label: item.label }))} />
        } />
        <PageBody>{searchQuery ? <FeedSearchResults tab="music" query={searchQuery} /> : renderContent()}</PageBody>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-2.75rem)] lg:h-[calc(100vh-0rem)]">
      {/* Sub-tab Navigation - Only shown when filters toggled */}
      <AnimatePresence mode="wait">
        {showFilters && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            data-feed-chrome
            className="flex-shrink-0 px-2 sm:px-3 pb-2 bg-black overflow-y-clip overflow-x-visible"
          >
            <div ref={musicSubTabLayerRef} className="relative overflow-visible">
              <GlassIndicator ref={musicSubIndicatorRef} rect={musicSubTabRect} borderRadius="0.5rem" enableTransition={!isMusicSubDragging} />
              {musicSubTabRect.ready && (
                <div
                  className="absolute z-30 cursor-grab active:cursor-grabbing"
                  style={{
                    transform: `translate(${musicSubTabRect.x}px, ${musicSubTabRect.y}px)`,
                    width: musicSubTabRect.width,
                    height: musicSubTabRect.height,
                  }}
                  onPointerDown={handleMusicSubDragStart}
                  onPointerMove={handleMusicSubDragMove}
                  onPointerUp={handleMusicSubDragEnd}
                  onPointerCancel={handleMusicSubDragEnd}
                />
              )}
              <FadeRow className="relative z-20 flex gap-1.5 overflow-x-auto scrollbar-hide pl-1 py-1" onScroll={onMusicSubTabScroll}>
                {MUSIC_SUB_TABS.map((tab) => {
                  const isActive = activeSubTab === tab.value;
                  return (
                    <button
                      key={tab.value}
                      ref={(el) => {
                        setMusicSubTabRef(tab.value)(el);
                        musicSubTabPositions.current[tab.value] = el;
                      }}
                      onClick={() => setActiveSubTab(tab.value)}
                      className={cn(
                        'relative z-40 flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors text-xs whitespace-nowrap font-medium',
                        isActive ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                      )}
                    >
                      <span className="relative z-10 flex items-center gap-1.5">
                        {tab.icon ? (
                          <tab.icon className="w-3.5 h-3.5" />
                        ) : tab.customIcon ? (
                          <img src={tab.customIcon} alt="" className="w-3.5 h-3.5 object-contain" />
                        ) : null}
                        {tab.label}
                      </span>
                    </button>
                  );
                })}
              </FadeRow>
            </div>
            {/* Only the two tabs whose layout it changes: on Talks, Tracks, Radio and Stages it did nothing. */}
            {(activeSubTab === 'all' || activeSubTab === 'videos') && <div className="hidden md:block pt-3 px-1"><FeedViewFilterRow tab="music" /></div>}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Content - Scrollable */}
      <div
        data-music-overview={tabRequest && activeSubTab === 'all' && !searchQuery ? '' : undefined}
        className="flex-1 overflow-y-auto px-2 sm:px-3"
      >
        {searchQuery ? <FeedSearchResults tab="music" query={searchQuery} /> : renderContent()}
      </div>

    </div>
  );
}
