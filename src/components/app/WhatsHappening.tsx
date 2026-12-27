import { roomPlace, useGameLobbies } from '@/hooks/use-game-lobbies';
import { lobbyFace, useLobbyDetails } from '@/components/app/arcade/LobbyDetails';
import Hash from "@/components/ui/cut-icons/topics";
import Flame from "@/components/ui/cut-icons/trending";
import { translateCopy as _translateCopy } from '@/i18n/copy';
import { useTranslation as _useCopy } from 'react-i18next';
import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';
import React, { Suspense, memo, useState, useRef, useCallback, useEffect } from 'react';
import { PersonName } from '@/components/app/person/PersonName';
// Lazy: GoLiveModal imports minting/wallet contract code, and WhatsHappening
// is eager via RightSidebar/AppLayout — a static import here would pull the
// wallet stack into the entry bundle (scripts/check-entry-bundle.mjs fails
// the build if that happens).
const GoLiveModal = React.lazy(() =>
  import('@/components/app/modals/GoLiveModal').then(m => ({ default: m.GoLiveModal }))
);
import { useStableNavigate } from '@/hooks/use-stable-navigate';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import Radio from "@/components/ui/cut-icons/live";
import Video from "@/components/ui/cut-icons/video";
import Users from "@/components/ui/cut-icons/communities";

import Search from "@/components/ui/cut-icons/search";
import Mic from "@/components/ui/cut-icons/mic";

import { motion, AnimatePresence } from 'framer-motion';
import { TickerLogo } from './TickerLogo';
import { isDhbSymbol } from '@/lib/market/dhb-symbols';
import { cn } from '@/lib/utils';
import { LiquidGlassBubble2 } from '@/components/ui/liquid-glass-bubble-2';
import { getTopTickers, type TickerPeriod } from '@/lib/ticker-search-tracker';
import { TrendingTopicsList } from './TrendingTopicsList';
import { BadgedName } from '@/components/app/BadgedName';
import { useStage, useLiveSpaces } from '@/contexts/StageContext';
import { useDeHubLive, DEFAULT_DEHUB_LIVE_QUERY_OPTIONS, mapApiLiveStreamToLocal } from '@/hooks/use-dehub-feed';
import { useDiscoveryTab, type DiscoveryTab, type DiscoverySurface } from '@/hooks/use-discovery-tab';
import { LiveRipple } from '@/components/app/LiveRipple';
import { LoadFailed } from '@/components/app/LoadFailed';

type Tab = DiscoveryTab;

const TICKER_PERIODS: { value: TickerPeriod; label: string }[] = [
  { value: '1d', label: '1D' },
  { value: '1w', label: '1W' },
  { value: '1m', label: '1M' },
  { value: '1y', label: '1Y' },
  { value: 'all', get label() { return _translateCopy("copy.a52ace420f21", { defaultValue: "All" }); } },
];

const PERIOD_INDEX: Record<string, number> = { '1d': 0, '1w': 1, '1m': 2, '1y': 3, 'all': 4 };

const slideVariants = {
  enter: (dir: number) => ({ x: dir > 0 ? 60 : -60, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (dir: number) => ({ x: dir > 0 ? -60 : 60, opacity: 0 }),
};

const slideTransition = { type: 'tween' as const, duration: 0.2, ease: [0.25, 0.1, 0.25, 1] as [number, number, number, number] };

interface WhatsHappeningProps {
  surface?: DiscoverySurface;
}

export const WhatsHappening = memo(function WhatsHappening({ surface = 'sidebar' }: WhatsHappeningProps) {
  const { t: _copy } = _useCopy();
  // RightSidebar already unmounts below lg. Pause cached Explore pages
  // without subscribing each instance to another breakpoint listener.
  const isVisibleInstance = React.useContext(CachedPageActiveContext);
  const navigate = useStableNavigate();
  const { openModal: openStagesModal, joinSpace } = useStage();
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useDiscoveryTab(surface);
  const [hasTabInteracted, setHasTabInteracted] = useState(false);
  const [tickerPeriod, setTickerPeriod] = useState<TickerPeriod>('all');
  const tickerDirRef = useRef(0);
  const [showGoLive, setShowGoLive] = useState(false);
  // Mount on first open, keep mounted afterwards (close animation).
  const [goLiveMounted, setGoLiveMounted] = useState(false);
  useEffect(() => {
    if (showGoLive) setGoLiveMounted(true);
  }, [showGoLive]);

  // Warm all ticker periods so switching period is instant — but
  // ONLY while the tickers tab is actually visible. This sidebar is mounted
  // on every /app route, and unconditional refetchIntervals here meant five
  // ticker polls running forever in the background on every page.
  const tickersActive = activeTab === 'tickers' && isVisibleInstance;
  useQuery({ queryKey: ['trending-tickers', '1d' as TickerPeriod], queryFn: () => getTopTickers(10, '1d'), staleTime: 120_000, refetchInterval: 120_000, enabled: tickersActive, placeholderData: (p: any) => p });
  useQuery({ queryKey: ['trending-tickers', '1w' as TickerPeriod], queryFn: () => getTopTickers(10, '1w'), staleTime: 120_000, refetchInterval: 120_000, enabled: tickersActive, placeholderData: (p: any) => p });
  useQuery({ queryKey: ['trending-tickers', '1m' as TickerPeriod], queryFn: () => getTopTickers(10, '1m'), staleTime: 120_000, refetchInterval: 120_000, enabled: tickersActive, placeholderData: (p: any) => p });
  useQuery({ queryKey: ['trending-tickers', '1y' as TickerPeriod], queryFn: () => getTopTickers(10, '1y'), staleTime: 120_000, refetchInterval: 120_000, enabled: tickersActive, placeholderData: (p: any) => p });
  const { data: topTickers = [], isPending: tickersPending, isLoadingError: tickersFailed, refetch: refetchTickers } = useQuery({
    queryKey: ['trending-tickers', tickerPeriod],
    queryFn: () => getTopTickers(10, tickerPeriod),
    staleTime: 120_000,
    refetchInterval: 120_000,
    enabled: tickersActive,
    placeholderData: (previousData) => previousData,
  });

  const handleTickerPeriodChange = useCallback((newPeriod: TickerPeriod) => {
    tickerDirRef.current = PERIOD_INDEX[newPeriod] - PERIOD_INDEX[tickerPeriod];
    setTickerPeriod(newPeriod);
  }, [tickerPeriod]);

  const handleTickerClick = (symbol: string) => {
    navigate(`/app/explore?q=${encodeURIComponent('$' + (isDhbSymbol(symbol) ? 'RIFT' : symbol))}`);
  };

  const handleMainTabChange = useCallback((tab: Tab) => {
    setHasTabInteracted(true);
    setActiveTab(tab);
  }, [setActiveTab]);

  const tabIcons: Record<Tab, typeof Hash> = { posts: Hash, stages: Radio, tickers: Flame };
  // Icon-only tabs need a spoken name.
  const tabLabels: Record<Tab, string> = { posts: t('sidebar.posts'), stages: t('stages.title', 'Stages'), tickers: t('sidebar.tickers') };

  // Live stages for the stages tab — shared from StageProvider's single
  // fetch + realtime channel (was a duplicate query + 60s poll here).
  const liveStages = useLiveSpaces().slice(0, 10);
  // Live video streams. The tab used to list audio Stages only, so a creator
  // broadcasting video showed "No one live right now". Same query key as the
  // Live feed and home carousel, so the cache is shared and nothing refetches.
  const { data: liveData } = useDeHubLive({ ...DEFAULT_DEHUB_LIVE_QUERY_OPTIONS, enabled: isVisibleInstance });
  const liveStreams = React.useMemo(() => {
    const all = liveData?.pages.flatMap(page => page.data || []) ?? [];
    return all.map((stream, index) => mapApiLiveStreamToLocal(stream, index)).filter(s => s.isLive).slice(0, 10);
  }, [liveData]);
  const rooms = useGameLobbies(isVisibleInstance);
  // HQ lists everyone inside; here one row per floor is enough.
  const lobbies = rooms.filter((room, i) => !room.hqFloor || rooms.findIndex(other => other.hqFloor === room.hqFloor) === i);
  const { select, details } = useLobbyDetails(lobbies);
  const hasAnyLive = lobbies.length > 0 || liveStreams.length > 0 || liveStages.length > 0;

  return (
    <div data-side-panel data-discovery-surface={surface} className="bg-zinc-900 rounded-2xl overflow-hidden relative">
      {details}
      {/* Icon tab switcher — matches TabbedSidePanel style */}
      <div data-side-panel-tabs className="flex">
        {(['posts', 'stages', 'tickers'] as Tab[]).map(tab => {
          const Icon = tabIcons[tab];
          const isStagesLive = tab === 'stages' && hasAnyLive;
          return (
            <button
              type="button"
              data-tab-btn
              data-tab-active={activeTab === tab}
              key={tab}
              onClick={() => handleMainTabChange(tab)}
              aria-label={tabLabels[tab]}
              title={tabLabels[tab]}
              aria-pressed={activeTab === tab}
              className={`relative flex-1 py-2.5 flex flex-col items-center justify-center transition-colors ${
                activeTab === tab
                  ? 'text-white'
                  : 'text-zinc-500 hover:text-zinc-300 [&:hover>.tab-hover-bg]:opacity-100'
              }`}
            >
              {activeTab === tab ? (
                <div data-active-tab-indicator className="absolute inset-0 bg-gradient-to-b from-zinc-800/60 to-transparent" />
              ) : (
                <div className="tab-hover-bg absolute inset-0 bg-gradient-to-b from-zinc-800/40 to-transparent opacity-0 transition-opacity" />
              )}
              <div className="relative z-10">
                <Icon className="w-4 h-4" />
                {isStagesLive && (
                  <span data-live-pulse className="absolute -top-1 -right-1.5 w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                )}
              </div>
            </button>
          );
        })}
        
      </div>

      <div data-side-panel-content className="p-4 pt-3">

      {/* Tab content. A tab out of view is clipped to this box, or its longer
          list would let a short one scroll on into empty space. */}
      <div style={{ height: 320 }} className="relative overflow-y-auto overflow-x-hidden scrollbar-thin scrollbar-thumb-zinc-700 scrollbar-track-transparent">
        {/* Posts tab — shared component */}
        <div
          className={cn(
            'transition-opacity duration-150',
            activeTab === 'posts'
              ? 'opacity-100 relative z-10'
              : 'opacity-0 pointer-events-none absolute inset-0 overflow-hidden'
          )}
        >
          <TrendingTopicsList minHeight={0} />
        </div>

        {/* Stages tab */}
        <div
          className={cn(
            'transition-opacity duration-150',
            activeTab === 'stages'
              ? 'opacity-100 relative z-10 flex flex-col h-full'
              : 'opacity-0 pointer-events-none absolute inset-0 overflow-hidden flex flex-col'
          )}
        >
          {hasAnyLive ? (
            <div className="flex flex-col gap-1">
              {lobbies.map(room => (
                <button key={room.code} type="button" onClick={() => select(room.code)}
                  className="flex items-center gap-3 w-full px-3 py-2.5 rounded-xl hover:bg-zinc-800/60 text-left">
                  <span data-live-orbit="sm" data-game-lobby className="inline-flex shrink-0 rounded-avatar">
                    <span data-live-orbit-ring aria-hidden />
                    <img src={lobbyFace(room)} alt="" className="w-8 h-8 rounded-avatar object-cover" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium truncate">{roomPlace(room).name}</span>
                    <span className="flex items-center gap-2 text-[11px] text-zinc-500">
                      <span className="truncate">{room.host}</span>
                      <span className="shrink-0"><span className="text-emerald-400">●</span> {_copy('arcade.lobbyLabel', { defaultValue: 'Lobby' })} · {room.players}/{room.max}</span>
                    </span>
                  </span>
                </button>
              ))}
              {liveStreams.map((stream) => (
                <button
                  key={`stream-${stream.id}`}
                  data-live-stream-row
                  onClick={() => navigate(`/app/post/${stream.id}`, { state: { fromFeed: true } })}
                  className="flex items-center gap-3 w-full px-3 py-2.5 rounded-xl hover:bg-zinc-800/60 transition-colors group text-left"
                >
                  <LiveRipple live size="sm" className="rounded-avatar">
                    <div className="w-8 h-8 rounded-avatar bg-red-500/20 flex items-center justify-center shrink-0 overflow-hidden">
                      {stream.avatar ? (
                        <img src={stream.avatar} alt="" className="w-full h-full object-cover" loading="lazy" />
                      ) : (
                        <Video className="w-4 h-4 text-red-400" />
                      )}
                    </div>
                  </LiveRipple>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-zinc-200 font-medium truncate group-hover:text-white transition-colors">
                      {stream.title || stream.streamer}
                    </p>
                    <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                      <BadgedName address={stream.creatorId} lookupId={stream.creatorUsername || stream.creatorId}>
                        @{stream.creatorUsername || stream.creatorId?.slice(0, 6) || stream.streamer}
                      </BadgedName>
                      <span className="flex items-center gap-0.5">
                        <span data-live-pulse className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />{_copy("copy.b64ac05f17e6", { defaultValue: "Live" })}</span>
                    </div>
                  </div>
                </button>
              ))}
              {liveStages.map((stage) => (
                <button
                  key={stage.id}
                  onClick={() => { joinSpace(stage.id); }}
                  className="flex items-center gap-3 w-full px-3 py-2.5 rounded-xl hover:bg-zinc-800/60 transition-colors group text-left"
                >
                  <div className="w-8 h-8 rounded-lg bg-red-500/20 flex items-center justify-center shrink-0">
                    <Radio className="w-4 h-4 text-red-400" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-zinc-200 font-medium truncate group-hover:text-white transition-colors">
                      {stage.title}
                    </p>
                    <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                      <BadgedName address={stage.host_wallet_address} lookupId={stage.host_username || stage.host_wallet_address}>
                        <PersonName handle address={stage.host_wallet_address} person={{ username: stage.host_username }} />
                      </BadgedName>
                      <span className="flex items-center gap-0.5">
                        <Users className="w-3 h-3" />
                        {(stage.speaker_count || 1) + (stage.listener_count || 0)}
                      </span>
                      <span className="flex items-center gap-0.5">
                        <span data-live-pulse className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />{_copy("copy.b64ac05f17e6", { defaultValue: "Live" })}</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center flex-1 text-center">
              <p className="text-zinc-400 text-xs mb-3">{_copy("copy.6b0a0a83ec5c", { defaultValue: "No one live right now." })}</p>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => openStagesModal('create')}
                  className="w-9 h-9 rounded-xl bg-zinc-800 hover:bg-zinc-700 flex items-center justify-center text-white transition-colors"
                  title={_copy("copy.213834e9da05", { defaultValue: "Create stage" })}
                >
                  <Mic className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setShowGoLive(true)}
                  className="w-9 h-9 rounded-xl bg-zinc-800 hover:bg-zinc-700 flex items-center justify-center text-white transition-colors"
                  title={_copy("copy.7975f2a611d0", { defaultValue: "Live stream" })}
                >
                  <Video className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Tickers tab */}
        <div
          className={cn(
            'transition-opacity duration-150',
            activeTab === 'tickers'
              ? 'opacity-100 relative z-10'
              : 'opacity-0 pointer-events-none absolute inset-0 overflow-hidden'
          )}
        >
          {/* Period tabs */}
          <div className="flex mb-2">
            {TICKER_PERIODS.map(p => (
              <button
                data-tab-btn
                key={p.value}
                onClick={() => handleTickerPeriodChange(p.value)}
                className={cn(
                  'flex-1 text-xs font-semibold transition-colors duration-150 text-center py-1',
                  tickerPeriod === p.value
                    ? 'text-white'
                    : 'text-zinc-500 hover:text-zinc-300'
                )}
              >
                {p.label}
              </button>
            ))}
          </div>

          <AnimatePresence mode="popLayout" custom={tickerDirRef.current} initial={false}>
            <motion.div
              key={tickerPeriod}
              custom={tickerDirRef.current}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={slideTransition}
            >
              {topTickers.length > 0 ? (
                <div className="flex flex-col gap-1">
                  {topTickers.map((ticker, i) => (
                    <button
                      key={ticker.symbol}
                      onClick={() => handleTickerClick(ticker.symbol)}
                      className="flex items-center justify-between w-full px-3 py-2 rounded-xl hover:bg-zinc-800/60 transition-colors group text-left"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-xs text-zinc-500 tabular-nums w-4 shrink-0">{i + 1}</span>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <TickerLogo symbol={ticker.symbol} size={16} />
                          <span className="text-sm text-zinc-200 font-medium truncate group-hover:text-white transition-colors">
                            {isDhbSymbol(ticker.symbol) ? 'RIFT' : ticker.symbol}
                          </span>
                        </div>
                      </div>
                      <span className="text-[11px] text-zinc-500 shrink-0 ml-2">
                        {_copy("copy.429351cfbad1", { count: ticker.search_count, defaultValue_one: "{{count}} search", defaultValue_other: "{{count}} searches", defaultValue: "{{count}} searches" })}
                      </span>
                    </button>
                  ))}
                </div>
              ) : tickersPending ? (
                // Quiet rows while it loads, as in the topics list beside it.
                <div className="flex flex-col gap-1" aria-hidden="true">
                  {Array.from({ length: 5 }, (_, i) => <div key={i} className="h-9 rounded-xl bg-zinc-800/30" />)}
                </div>
              ) : tickersFailed ? (
                <LoadFailed onRetry={refetchTickers} />
              ) : (
                <EmptyState icon={Search} text={t('sidebar.noTickersYet')} />
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* On Explore itself there is nowhere further to go. */}
      {surface === 'sidebar' && (
        <div data-view-all className="relative z-20">
          <LiquidGlassBubble2
            label={t('commandCentre.viewAll', 'View all')}
            onClick={() => {
              if (activeTab === 'stages') { openStagesModal('browse'); }
              else { navigate('/app/explore'); }
            }}
            width="100%"
            height="auto"
            className="-mt-1 [&>div]:!py-2 [&>div]:from-zinc-900/90 [&>div]:to-white/5 [&>div]:before:from-transparent [&>div]:after:from-transparent"
          />
        </div>
      )}
      </div>
      {goLiveMounted && (
        <Suspense fallback={null}>
          <GoLiveModal isOpen={showGoLive} onClose={() => setShowGoLive(false)} />
        </Suspense>
      )}
    </div>
  );
});

function EmptyState({ icon: Icon, text }: { icon: React.ElementType; text: string }) {
  return (
    // Phones: centred in the fixed-height tab box, so an empty tab is one
    // finished picture instead of an icon at the top over a blank band.
    <div className="flex flex-col items-center justify-center py-6 text-center max-md:min-h-[268px]">
      <div className="w-10 h-10 rounded-xl bg-zinc-800 flex items-center justify-center mb-2.5">
        <Icon className="w-5 h-5 text-zinc-500" />
      </div>
      <p className="text-zinc-400 text-xs">{text}</p>
    </div>
  );
}
