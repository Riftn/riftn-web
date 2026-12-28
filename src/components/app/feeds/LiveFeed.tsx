import { LiveDot } from '@/components/app/live/LiveDot';
import { useHomePostFilter } from '@/hooks/use-home-post-filter';
import { AppState } from '@/components/app/AppState';
import { FeedViewFilterRow } from '@/components/app/feeds/FeedViewFilterRow';
import { useFeedViewMode } from '@/lib/feed-view-mode';
import { useTranslation as _useCopy } from 'react-i18next';
/**
 * Live Feed Component
 * ===================
 * Displays live streams and TV channels with sub-tab navigation.
 * Fetches content from Riftn API and iptv-org.
 * 
 * @module components/app/feeds/LiveFeed
 */

import { useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAutoRetryFeed } from '@/hooks/use-auto-retry-feed';
import { Tv } from "lucide-react";
import RefreshCw from "@/components/ui/cut-icons/refresh";
import Radio from "@/components/ui/cut-icons/live";

import ChevronRight from "@/components/ui/cut-icons/next";

import { useNavigate } from 'react-router-dom';
import { LiveFeedSkeleton } from '@/components/app/feeds/FeedSkeletons';
import { cn } from '@/lib/utils';
import { LiveCard } from '@/components/app/cards/LiveCard';
import { useDeHubLive, DEFAULT_DEHUB_LIVE_QUERY_OPTIONS, mapApiLiveStreamToLocal } from '@/hooks/use-dehub-feed';
import { SwipeableCarousel } from '@/components/app/SwipeableCarousel';
import { TVPreviewCard } from '@/components/app/tv/TVPreviewCard';
import { StagesCarousel } from '@/components/app/music/StagesCarousel';
import { useQuery } from '@tanstack/react-query';
import { getTVChannelsByCountry } from '@/lib/api/live-tv';
import { GlassFilterRow } from '@/components/app/feeds/GlassFilterRow';
import { openStageModal } from '@/contexts/StageContext';
import { supabase } from '@/integrations/supabase/client';
import { CinematicLive } from '@/components/app/feeds/CinematicLive';
import { useCinematicPhone } from '@/hooks/use-cinematic-phone';
import { usePersistedFeedFilter } from '@/hooks/use-persisted-feed-filter';
import { LIVE_GAMES, streamMatchesGame } from '@/constants/live-games';

import { formatCount } from '@/lib/format-count';
import { LoadFailed } from '@/components/app/LoadFailed';
// Only a stored game id or "all" is a valid saved category; ids from the old
// placeholder list fall back to all.
const CATEGORY_FILTER_VALUES: (string | null)[] = [null, ...LIVE_GAMES.map(g => g.id)];

interface LiveFeedProps {
  isRefreshing?: boolean;
  showFilters?: boolean;
}

export function LiveFeed({ isRefreshing = false, showFilters = false }: LiveFeedProps) {
  const { t: _copy } = _useCopy();

  const [selectedCategory, setSelectedCategory] = usePersistedFeedFilter<string | null>('live', 'category', null, CATEGORY_FILTER_VALUES);
  const game = LIVE_GAMES.find(g => g.id === selectedCategory) || null;
  const navigate = useNavigate();
  const cinematic = useCinematicPhone();
  // The feed's View pick: Wide/Grid lays the streams out as a grid across the width.
  const wide = useFeedViewMode() !== 'posts';


  // Fetch 5 TV channels for the carousel preview
  const { data: tvChannels = [] } = useQuery({
    queryKey: ['tv-channels-preview'],
    queryFn: () => getTVChannelsByCountry('all', 5),
    staleTime: 5 * 60 * 1000,
  });

  // Fetch live content from Riftn API
  const {
    data: apiData,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading: isApiLoading,
    isError,
    isLoadingError,
    refetch,
    error,
  } = useDeHubLive(DEFAULT_DEHUB_LIVE_QUERY_OPTIONS);

  // Map API data to LiveStream items
  const publicPost = useHomePostFilter();
  const streams = useMemo(() => {
    if (!apiData?.pages) return [];
    const allStreams = apiData.pages.flatMap(page => page.data || []);
    return allStreams.filter(publicPost).map((stream, index) => mapApiLiveStreamToLocal(stream, index));
  }, [apiData, publicPost]);

  // No infinite scroll needed - streams are shown in a carousel

  // The category a stream carries is matched to a game by name, the same way
  // the phone layout (CinematicLive) and the app do it.
  const shownStreams = useMemo(
    () => (game ? streams.filter(s => streamMatchesGame(s.game, game)) : streams),
    [streams, game],
  );
  const streamsPerGame = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const g of LIVE_GAMES) counts[g.id] = streams.filter(s => streamMatchesGame(s.game, g)).length;
    return counts;
  }, [streams]);

  const { isAutoRetrying } = useAutoRetryFeed({
    itemCount: streams.length,
    isLoading: isApiLoading,
    isError,
    refetch,
  });

  const isLoading = isApiLoading || isRefreshing || isAutoRetrying;

  // Empty state component
  const EmptyState = () => isLoadingError ? <LoadFailed icon="live" size="section" onRetry={refetch} /> : (
    <AppState icon="live" title={_copy("copy.b0fa8ed37810", { defaultValue: "Nobody is live right now." })} />
  );

  const categoryItems = useMemo(() => [
    { key: 'all', label: _copy("copy.a52ace420f21", { defaultValue: "All" }) },
    ...LIVE_GAMES.map(g => ({ key: g.id, label: g.name })),
  ], [_copy]);

  // System theme on phones: who's live, top games and a grid of streams.
  if (cinematic) {
    return (
      <div className="px-2">
        <CinematicLive streams={streams} isLoading={isLoading} tvChannels={tvChannels} emptyState={<EmptyState />} showFilters={showFilters} />
      </div>
    );
  }

  return (
    <div data-feed-root className="p-2 sm:p-3 pt-0 sm:pt-0 space-y-4">
      {/* Categories filter - toggles via tab re-click or settings icon */}
      <AnimatePresence>
        {showFilters && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div data-no-swipe data-feed-filter-panel className="relative rounded-xl border border-white/[0.12] bg-white/[0.03] backdrop-blur-[24px] px-2 sm:px-3 py-3">
              <span className="text-xs text-zinc-500 mb-2 block">{_copy("copy.b8b1d894c683", { defaultValue: "Categories" })}</span>
              <GlassFilterRow
                items={categoryItems}
                activeKey={selectedCategory || 'all'}
                onSelect={(key) => setSelectedCategory(key === 'all' ? null : key)}
              />
              <div className="hidden md:block pt-4"><FeedViewFilterRow tab="live" /></div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {isLoading ? (
        <LiveFeedSkeleton />
      ) : (
        <>
          {/* Streams */}
          <div data-scene-pane data-live-row className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="font-bold text-white flex items-center gap-2">
                {shownStreams.some(s => s.isLive) && <LiveDot className="size-2" />}{game ? game.name : _copy("copy.bfd297afbf9e", { defaultValue: "Streams" })}</h2>
              {game && (
                <button onClick={() => setSelectedCategory(null)} className="text-zinc-300 text-sm hover:underline">{_copy("copy.e1c32645f2f8", { defaultValue: "Show all" })}</button>
              )}
            </div>

            {streams.length === 0 ? (
              <EmptyState />
            ) : shownStreams.length === 0 ? (
              <p className="px-1 py-6 text-center text-sm text-zinc-400">{_copy("copy.1de134eff461", { defaultValue: "No one is streaming " })}{game?.name}{_copy("copy.51599ee1733e", { defaultValue: " right now." })}</p>
            ) : (
              wide ? (
                // Wide feed: every stream on screen at once, a row of 2 to 5.
                <div data-live-wide-grid className="grid gap-3 grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 min-[2200px]:grid-cols-5">
                  {shownStreams.map((stream) => (
                    <div key={stream.id} className="min-w-0">
                      <LiveCard stream={stream} />
                    </div>
                  ))}
                </div>
              ) : (
              <SwipeableCarousel>
                <div className="flex gap-3 overflow-x-auto scrollbar-hide pr-12">
                  {shownStreams.map((stream) => (
                    <div key={stream.id} className="flex-shrink-0 w-72 sm:w-80">
                      <LiveCard stream={stream} />
                    </div>
                  ))}
                </div>
              </SwipeableCarousel>
              )
            )}
          </div>

          {/* Stages Carousel - between Streams and TV */}
          <div data-scene-pane data-live-row>
            <StagesCarousel onOpenStages={() => openStageModal('browse')} />
          </div>

          {/* TV Carousel */}
          {tvChannels.length > 0 && (
            <div data-scene-pane data-live-row className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h2 className="font-bold text-white flex items-center gap-2">
                  <Tv className="w-4 h-4" />
                  TV
                </h2>
                <button 
                  onClick={() => navigate('/app/tv')}
                  className="text-zinc-400 text-sm hover:text-white transition-colors flex items-center gap-1"
                >{_copy("copy.e1c32645f2f8", { defaultValue: "Show all" })}<ChevronRight className="w-4 h-4" />
                </button>
              </div>
              
              <SwipeableCarousel>
                <div className="flex gap-3 overflow-x-auto scrollbar-hide pr-12">
                  {tvChannels.map((channel) => (
                    <div key={channel.id} className="flex-shrink-0 w-48 sm:w-56">
                      <TVPreviewCard channel={channel} />
                    </div>
                  ))}
                </div>
              </SwipeableCarousel>
            </div>
          )}

          {/* Categories Carousel - at bottom */}
          <div data-scene-pane data-live-row className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="font-bold text-white">{_copy("copy.b8b1d894c683", { defaultValue: "Categories" })}</h2>
            </div>
            
            <SwipeableCarousel>
              <div className="flex gap-3 overflow-x-auto scrollbar-hide pr-12">
                {LIVE_GAMES.map((category) => (
                  <button
                    key={category.id}
                    onClick={() => setSelectedCategory(selectedCategory === category.id ? null : category.id)}
                    aria-pressed={selectedCategory === category.id}
                    className={cn('flex-shrink-0 group transition-opacity', game && game.id !== category.id && 'opacity-50')}
                  >
                    <div className={cn('w-24 sm:w-28 overflow-hidden rounded-xl', selectedCategory === category.id && 'ring-2 ring-red-500')}>
                      <img 
                        src={category.image} 
                        alt={category.name}
                        loading="lazy"
                        className="w-full aspect-[3/4] object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                    </div>
                    <div className="mt-1.5 text-left">
                      <p className="text-white text-xs font-medium truncate w-24 sm:w-28">{category.name}</p>
                      <div className="flex items-center gap-2 text-zinc-500 text-xs">
                        <span className="flex items-center gap-0.5">
                          <Radio className="w-3 h-3" />
                          {formatCount(streamsPerGame[category.id] ?? 0)}
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </SwipeableCarousel>
          </div>

        </>
      )}

    </div>
  );
}
