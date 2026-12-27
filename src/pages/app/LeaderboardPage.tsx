import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { tokenLabel } from '@/lib/token-label';
import { useTranslation as _useCopy } from 'react-i18next';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
/**
 * Leaderboard Page
 * ================
 * Displays top DHB token holders and tippers from the Riftn API.
 */

import { BrandIcon } from '@/components/app/war/WarHudIcon';
import { PageBody, PageIsland, PageTabs, usePhonePill } from '@/components/app/page-kit/PageKit';
import { AppState } from '@/components/app/AppState';
import { useState, useMemo, useCallback, useRef, useLayoutEffect, useEffect, type ReactElement, type ReactNode } from 'react';
import { useNextPageAhead } from '@/hooks/use-next-page-ahead';
import { keepRows } from '@/lib/kept-rows';
import { Link } from 'react-router-dom';
import { useRouteVisible } from '@/hooks/use-route-visible';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { ArrowUpRight, CreditCard, Heart, UserCheck, ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import Wallet from "@/components/ui/cut-icons/wallet";
import Users from "@/components/ui/cut-icons/communities";
import Live from "@/components/ui/cut-icons/live";
import RefreshCw from "@/components/ui/cut-icons/refresh";

import { liveTime, rankLive, type LiveMetric } from '@/lib/live-board';
import { metrics, scoreText, personal, type Metric } from '@/lib/audience-board';
import Search from "@/components/ui/cut-icons/search";
import Share2 from "@/components/ui/cut-icons/feedshare";

import { toast } from 'sonner';
import trophyIcon from '@/assets/trophy-icon.png';
import medal1 from '@/assets/medal-1.png';
import medal2 from '@/assets/medal-2.png';
import medal3 from '@/assets/medal-3.png';
import medal4 from '@/assets/medal-4.png';
import medal5 from '@/assets/medal-5.png';
import medal6 from '@/assets/medal-6.png';
import medal7 from '@/assets/medal-7.png';
import medal8 from '@/assets/medal-8.png';
import medal9 from '@/assets/medal-9.png';
import medal10 from '@/assets/medal-10.png';

import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { useAppTheme } from '@/contexts/ThemeContext';
import { isLightChoice } from '@/lib/theme-light';
import { cn } from '@/lib/utils';
import { useAuthPrompt, AuthPrompt } from '@/components/app/AuthPrompt';
import { LeaderboardUserAvatar } from '@/components/app/LeaderboardUserAvatar';
import { apiCall } from '@/lib/api/dehub/core';
import { useLeaderboardLive } from '@/hooks/use-leaderboard-live';
import { getLeaderboard, type LeaderboardSortMode, type LeaderboardEntry, type LeaderboardPeriod } from '@/lib/api/dehub';
import { dehubAuthHeaders } from '@/lib/ai-invoke';
import { getAffiliateLeaderboard, getAffiliateLinkViewsLeaderboard, type AffiliateLeaderboardEntry } from '@/lib/api/affiliate-leaderboard';
import { getOgChallengeLeaderboard, type OgChallengeEntry } from '@/lib/api/og-challenge-leaderboard';
import Trophy from "@/components/ui/cut-icons/leaderboard";
import { buildAvatarUrl } from '@/lib/media-url';
import { LiveDot } from '@/components/app/live/LiveDot';
import { NameBadge } from '@/components/app/NameBadge';
import { SEOHead } from '@/components/SEOHead';
import { DeHubPageLoader } from '@/components/app/DeHubLoader';
import {
  applyLeaderboardRules,
  formatLeaderboardNumber,
  getEntryValue,
  hasDelta,
  isHidden,
  type RankedEntry,
} from '@/lib/leaderboard-rules';

import { formatAffiliateViews, formatCount } from '@/lib/format-count';
import { profilePath } from '@/lib/profile-path';
import { someone } from '@/lib/person-name';
import { LoadFailed } from '@/components/app/LoadFailed';
// Same project URL and fallback as src/integrations/supabase/client.ts.
const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://aigxuutjaqsywioxjefr.supabase.co';

type CategoryType = 'holdings' | 'sentTips' | 'receivedTips' | 'followers' | 'likes' | 'subscribers' | 'live' | 'affiliates' | 'ogChallenge';

// `apiSort` is null for a category that is not served by /api/leaderboard.
const categories: { id: CategoryType; labelKey: string; icon: typeof Wallet; apiSort: LeaderboardSortMode | null }[] = [
  { id: 'holdings', labelKey: 'leaderboard.holdings', icon: Wallet, apiSort: 'holdings' },
  { id: 'sentTips', labelKey: 'leaderboard.spent', icon: ArrowUpRight, apiSort: 'sentTips' },
  { id: 'receivedTips', labelKey: 'leaderboard.earned', icon: CreditCard, apiSort: 'receivedTips' },
  { id: 'followers', labelKey: 'leaderboard.followers', icon: Users, apiSort: 'followers' },
  { id: 'likes', labelKey: 'leaderboard.likes', icon: Heart, apiSort: 'likes' },
  { id: 'subscribers', labelKey: 'leaderboard.subscribers', icon: UserCheck, apiSort: 'subscribers' },
  { id: 'live', labelKey: 'leaderboard.live', icon: Live, apiSort: 'live' },
  { id: 'affiliates', labelKey: 'leaderboard.affiliates', icon: Share2, apiSort: null },
  // Invites that brought back original DHB holders (lib/api/og-challenge-leaderboard).
  { id: 'ogChallenge', labelKey: 'leaderboard.ogChallenge', icon: Trophy, apiSort: null },
];

const timePeriods: { id: LeaderboardPeriod; labelKey: string }[] = [
  { id: 'day', labelKey: 'leaderboard.day' },
  { id: 'week', labelKey: 'leaderboard.week' },
  { id: 'month', labelKey: 'leaderboard.month' },
  { id: 'year', labelKey: 'leaderboard.year' },
  { id: 'all', labelKey: 'leaderboard.allTime' },
];

/** What the Affiliates board ranks on: people who joined, or visits to the invite link. */
type AffiliateMetric = 'joined' | 'views';

const MEDALS = [medal1, medal2, medal3, medal4, medal5, medal6, medal7, medal8, medal9, medal10];

/** Boards whose figure is a DHB amount rather than a count. */
const DHB_CATEGORIES: readonly CategoryType[] = ['holdings', 'sentTips', 'receivedTips'];

const PAGE_SIZE = 25;

const getRankStyle = (rank: number) => {
  switch (rank) {
    case 1:
      return 'bg-yellow-500 text-black';
    case 2:
      return 'bg-zinc-400 text-black';
    case 3:
      return 'bg-amber-600 text-white';
    default:
      return 'bg-zinc-700 text-white';
  }
};

const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/50';

export default function LeaderboardPage() {
  const { t: _copy } = _useCopy();
  const { t, i18n } = useTranslation();
  useLayoutEffect(() => {
    // Force scroll to top immediately and repeatedly to override any residual scroll position
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;

    // Additional attempts after paint to beat any async scroll restoration
    requestAnimationFrame(() => {
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    });

    const t = setTimeout(() => {
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    }, 50);

    return () => clearTimeout(t);
  }, []);
  const [searchQuery, setSearchQuery] = useSurfaceDraft("pages/app/LeaderboardPage.tsx:searchQuery", '');
  // ?board=og opens straight on the OG holder challenge (shared links).
  const [category, setCategory] = useState<CategoryType>(() =>
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('board') === 'og' ? 'ogChallenge'
      : typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('board') === 'live' ? 'live' : 'holdings');
  const [timePeriod, setTimePeriod] = useState<LeaderboardPeriod>('all');
  const [metric, setMetric] = useState<Metric>('posts');
  const [affiliateMetric, setAffiliateMetric] = useState<AffiliateMetric>('joined');
  const [liveMetric, setLiveMetric] = useState<LiveMetric>('longest');
  const [shimmerKey, setShimmerKey] = useState(0);
  const [sortDirection, setSortDirection] = useState<'desc' | 'asc'>('desc');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  // Showing 25 more used to draw every row again, in the middle of the flick
  // that asked for them.
  const [keepRow] = useState(() => keepRows<ReactElement>());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshCooldown, setRefreshCooldown] = useState(false);
  const queryClient = useQueryClient();
  const { isAuthenticated, walletAddress } = useAuth();
  const { theme, themeChoice } = useAppTheme();
  const isLightTheme = isLightChoice(themeChoice);
  const { isOpen: isAuthOpen, requireAuth, close: closeAuth } = useAuthPrompt();

  // Map category to API sort mode
  const apiSortMode = categories.find(c => c.id === category)?.apiSort || 'holdings';

  // Referrals aren't in the leaderboard API, so this one category is
  // aggregated out of Supabase instead. Everything downstream — search, the
  // sort toggle, the row markup — works off whichever list wins below.
  const isOgChallenge = category === 'ogChallenge';
  // Both referral boards are ranked here rather than by the API.
  const isAffiliates = category === 'affiliates' || isOgChallenge;
  // Affiliates can rank on people who joined or on visits to the invite link.
  const showLinkViews = category === 'affiliates' && affiliateMetric === 'views';

  const handleRefreshMe = useCallback(async () => {
    if (refreshCooldown || isRefreshing) return;

    requireAuth(async () => {
      if (!walletAddress) {
        toast.error(t('leaderboard.noWalletAddress'));
        return;
      }

      setIsRefreshing(true);
      try {
        // The function takes the wallet off the verified token, not a query param.
        const fnUrl = `${SUPABASE_URL}/functions/v1/refresh-leaderboard-user`;

        const res = await fetch(fnUrl, { headers: dehubAuthHeaders() });
        const result = await res.json();

        if (!res.ok || !result.success) {
          toast.error(result.error || t('leaderboard.refreshFailed'));
          return;
        }

        if (result.added) {
          toast.success(t('leaderboard.addedToLeaderboard', { balance: (result.balance as number).toLocaleString() }));
        } else {
          toast.info(result.reason || t('leaderboard.balanceTooLow', { balance: (result.balance as number).toLocaleString() }));
        }

        // The live board ranks on the API's balance, so ask the API to
        // re-read this wallet as well. Best effort: the cache write above
        // already succeeded.
        await apiCall(`/api/badge/refresh/${walletAddress}`, { method: 'POST' }).catch(() => undefined);

        // Refetch leaderboard data
        queryClient.invalidateQueries({ queryKey: ['leaderboard'] });

        // Start cooldown
        setRefreshCooldown(true);
        setTimeout(() => setRefreshCooldown(false), 30_000);
      } catch (err) {
        console.error('Refresh failed:', err);
        toast.error(t('leaderboard.refreshFailed'));
      } finally {
        setIsRefreshing(false);
      }
    });
  }, [refreshCooldown, isRefreshing, requireAuth, walletAddress, queryClient]);

  // This page lives in PersistentPageCache (never unmounts), so
  // refetchOnMount only ever fires once — the route gate below is the only
  // automatic refresh path after the first visit.
  const isLeaderboardRouteActive = useRouteVisible('leaderboard');
  useLeaderboardLive(isLeaderboardRouteActive);

  // The key is shared with the sidebar widget and the home-feed carousel, so
  // whichever surface fetched first feeds the others.
  const { data, isLoading, isLoadingError, refetch } = useQuery({
    queryKey: ['leaderboard', apiSortMode, timePeriod, apiSortMode === 'likes' ? metric : null],
    queryFn: () => getLeaderboard(apiSortMode, timePeriod, metric),
    staleTime: apiSortMode === 'followers' ? 0 : timePeriod === 'all' || apiSortMode === 'likes' || apiSortMode === 'live' || apiSortMode === 'sentTips' || apiSortMode === 'receivedTips' ? 60_000 : 5 * 60_000,
    gcTime: 2 * 60 * 60 * 1000,
    refetchOnMount: true,
    // Focus-refetch only while the leaderboard is actually on screen — an
    // unconditional refetch refired while hidden behind other routes, and an
    // unconditional false left the list frozen after the first visit.
    refetchOnWindowFocus: isLeaderboardRouteActive,
    // Route-gated background refresh so revisits see fresh ranks even
    // without a focus change (restarts on return because the gate is
    // reactive route state). All-time and audience boards come from the API,
    // which rebuilds each board once a minute; period boards are a daily
    // cache row, so polling those faster only re-reads the same row.
    refetchInterval: isLeaderboardRouteActive
      ? (apiSortMode === 'followers' || timePeriod === 'all' || apiSortMode === 'likes' || apiSortMode === 'live' || apiSortMode === 'sentTips' || apiSortMode === 'receivedTips' ? 60_000 : 15 * 60_000)
      : false,
    placeholderData: undefined,
    enabled: !isAffiliates,
  });

  const {
    data: affiliateData,
    isLoading: affiliateLoading,
    isLoadingError: affiliateError, refetch: refetchAffiliates,
  } = useQuery({
    queryKey: ['leaderboard', isOgChallenge ? 'ogChallenge' : showLinkViews ? 'affiliateViews' : 'affiliates', timePeriod],
    queryFn: (): Promise<AffiliateLeaderboardEntry[]> =>
      isOgChallenge
        ? getOgChallengeLeaderboard(timePeriod)
        : showLinkViews
          ? getAffiliateLinkViewsLeaderboard(timePeriod)
          : getAffiliateLeaderboard(timePeriod),
    enabled: isAffiliates,
    staleTime: 5 * 60_000,
    gcTime: 2 * 60 * 60 * 1000,
    refetchOnMount: true,
    refetchOnWindowFocus: isLeaderboardRouteActive,
    refetchInterval: isLeaderboardRouteActive ? 15 * 60_000 : false,
    placeholderData: keepPreviousData,
  });

  // Check if we're viewing a time-based period (shows delta)
  const isTimeDelta = timePeriod !== 'all';

  // Ranked once, from the full list, before search or the direction toggle
  // touch it — so a lone search hit keeps its real rank and "lowest first"
  // does not crown the smallest holder.
  const rankedEntries = useMemo<RankedEntry<LeaderboardEntry>[]>(() => {
    const source: LeaderboardEntry[] = isAffiliates
      ? (affiliateData ?? [])
      : (data?.result?.byWalletBalance || []);
    if (category === 'likes') return source.map((row, i) => ({ ...row, rank: row.rank ?? i + 1 }));
    const ranked = applyLeaderboardRules(source, { sort: category, period: timePeriod });
    if (category !== 'live') return ranked;
    return rankLive(ranked, liveMetric).map((row, i) => ({ ...row, rank: i + 1 }));
  }, [data, affiliateData, isAffiliates, category, timePeriod, liveMetric]);

  const entries = useMemo(() => {
    let list = rankedEntries;

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      list = list.filter((entry) =>
        entry.title?.toLowerCase().includes(query) ||
        entry.username?.toLowerCase().includes(query) ||
        entry.userDisplayName?.toLowerCase().includes(query) ||
        entry.account.toLowerCase().includes(query)
      );
    }

    return sortDirection === 'desc' ? list : [...list].reverse();
  }, [rankedEntries, searchQuery, sortDirection]);

  // Reset visible count when filters change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [category, metric, liveMetric, timePeriod, searchQuery, sortDirection]);

  const hasMore = visibleCount < entries.length;
  const total = entries.length;

  // The end marker only exists while there is more to show, and the count never
  // grows past the list.
  const sentinelRef = useNextPageAhead({
    hasNextPage: hasMore, isFetchingNextPage: false, near: 1200, shown: visibleCount,
    fetchNextPage: () => setVisibleCount(prev => (prev < total ? Math.min(prev + PAGE_SIZE, total) : prev)),
  });

  const visibleEntries = useMemo(() => entries.slice(0, visibleCount), [entries, visibleCount]);

  const getAvatarUrl = (entry: LeaderboardEntry) => {
    if (entry.avatarUrl && entry.account) {
      return buildAvatarUrl(entry.account, entry.avatarUrl);
    }
    return null;
  };

  const shortAccount = (_entry: LeaderboardEntry) => someone();

  const getDisplayName = (entry: LeaderboardEntry) => {
    return entry.userDisplayName || entry.username || shortAccount(entry);
  };

  const getHandle = (entry: LeaderboardEntry) => {
    if (entry.username) return `@${entry.username}`;
    return shortAccount(entry);
  };

  const isDhbCategory = DHB_CATEGORIES.includes(category);

  const ogValueParts = (entry: LeaderboardEntry): [string, string | null] => {
    const og = entry as OgChallengeEntry;
    const holders = String(t('leaderboard.ogHolders', { defaultValue: '{{count}} OG holders', count: og.directReferrals ?? 0 }));
    return [holders, og.ogDhb ? formatLeaderboardNumber(og.ogDhb) + ` ${tokenLabel()}` : null];
  };

  const hoursText = (seconds: number) => {
    const { h, m } = liveTime(seconds);
    if (h === 0) return String(t('leaderboard.liveMinutes', { defaultValue: '{{m}}m', m }));
    if (m === 0) return String(t('leaderboard.liveHoursOnly', { defaultValue: '{{h}}h', h }));
    return String(t('leaderboard.liveHours', { defaultValue: '{{h}}h {{m}}m', h, m }));
  };

  /** The line under a name: the handle, or on the Live board what they streamed. */
  const subline = (entry: LeaderboardEntry): string => {
    if (category === 'holdings' && entry.linkedWallets) {
      return `${getHandle(entry)} · ${t('leaderboard.linkedWallets', { defaultValue: '{{count}} linked wallets', count: entry.linkedWallets })}`;
    }
    if (category !== 'live') return getHandle(entry);
    if (liveMetric === 'total') {
      return String(t('leaderboard.liveStreams', { defaultValue: '{{count}} streams', count: entry.liveStreams ?? 0 }));
    }
    const day = entry.liveAt
      ? new Date(entry.liveAt).toLocaleDateString(i18n.language, { weekday: 'short', day: 'numeric', month: 'short' })
      : '';
    return [day, entry.liveTitle].filter(Boolean).join(' · ') || getHandle(entry);
  };

  const formatDisplayValue = (entry: LeaderboardEntry): string => {
    if (category === 'ogChallenge') {
      const [holders, dhb] = ogValueParts(entry);
      return dhb ? holders + ' · ' + dhb : holders;
    }
    if (category === 'affiliates') {
      const affiliate = entry as AffiliateLeaderboardEntry;
      if (typeof affiliate.linkViews === 'number') {
        return String(t('leaderboard.linkViewsCount', {
          defaultValue: '{{views}} views',
          count: affiliate.linkViews,
          views: formatAffiliateViews(affiliate.linkViews, i18n.language),
          interpolation: { alwaysFormat: false }, // Keep the counter formatter from shortening views.
        }));
      }
      const direct = t('leaderboard.directReferrals', {
        defaultValue: '{{count}} direct',
        count: affiliate.directReferrals ?? 0,
      });
      // Tier 2 is only meaningful once someone has it, so it stays off the row
      // rather than showing a column of zeroes.
      if (!affiliate.secondaryReferrals) return String(direct);
      const secondary = t('leaderboard.secondaryReferrals', {
        defaultValue: '{{count}} secondary',
        count: affiliate.secondaryReferrals,
      });
      return String(direct) + ' · ' + String(secondary);
    }
    if (category === 'live') {
      return hoursText((liveMetric === 'longest' ? entry.liveLongest : entry.liveTotal) ?? 0);
    }
    // The balance itself is what a hidden account withheld; counts on the
    // other boards are still public.
    if (category === 'holdings' && isHidden(entry)) {
      return t('leaderboard.hidden');
    }
    // A period row with no delta shows a dash — never the all-time figure,
    // which would put two different quantities in the same column.
    if (isTimeDelta && !hasDelta(entry, category, timePeriod)) {
      return '—';
    }
    const value = getEntryValue(entry, category, timePeriod);
    const prefix = isTimeDelta && value > 0 ? '+' : '';
    const formatted = `${prefix}${formatLeaderboardNumber(value)}`;
    return isDhbCategory ? t('leaderboard.amountTokens', { amount: formatted }) : formatted;
  };

  const valueTone = (entry: LeaderboardEntry): string => {
    if (category === 'live' || !isTimeDelta || !hasDelta(entry, category, timePeriod)) return 'text-white';
    const value = getEntryValue(entry, category, timePeriod);
    if (Math.abs(value) <= 0.01) return 'text-white';
    return value > 0 ? 'text-green-400' : 'text-red-400';
  };

  const currentCategory = categories.find(c => c.id === category);
  const valueHeading = category === 'likes' ? t(metrics[metric]) : category === 'live'
    ? (liveMetric === 'longest' ? t('leaderboard.liveLongest', { defaultValue: 'Longest stream' }) : t('leaderboard.liveTotal', { defaultValue: 'Total hours' })) : showLinkViews
    ? t('leaderboard.linkViews', { defaultValue: 'Link views' })
    : currentCategory ? t(currentCategory.labelKey) : t('leaderboard.value');

  const affiliateMetricTabs = [
    { id: 'joined' as const, label: t('leaderboard.joined', { defaultValue: 'Joined' }) },
    { id: 'views' as const, label: t('leaderboard.linkViews', { defaultValue: 'Link views' }) },
  ];
  const pickAffiliateMetric = (key: AffiliateMetric) => {
    setAffiliateMetric(key);
    setShimmerKey(k => k + 1);
    setSortDirection('desc');
  };

  const liveMetricTabs = [
    { id: 'longest' as const, label: t('leaderboard.liveLongest', { defaultValue: 'Longest stream' }) },
    { id: 'total' as const, label: t('leaderboard.liveTotal', { defaultValue: 'Total hours' }) },
  ];
  const pickLiveMetric = (key: LiveMetric) => {
    setLiveMetric(key);
    setShimmerKey(k => k + 1);
    setSortDirection('desc');
  };

  // The two sources are mutually exclusive — one query is always disabled —
  // so the page's states just follow whichever is live.
  const listLoading = isAffiliates ? affiliateLoading : isLoading;
  // Only when nothing is on screen: a refresh that failed behind a loaded board keeps the board.
  const listError = isAffiliates ? affiliateError : isLoadingError;

  const sortToggleLabel = sortDirection === 'desc' ? t('leaderboard.highestFirst') : t('leaderboard.lowestFirst');

  // Phones get the app's layout: the categories as labelled chips under the
  // pill (lit one first), the periods, a "Highest first" line, then flat rows.
  const phone = usePhonePill();
  // Everything a row reads besides its own entry. Something new it uses goes in here too.
  const rowsDrawnFrom = [category, metric, liveMetric, timePeriod, showLinkViews, phone, isLightTheme, shimmerKey, t, i18n.language];
  const pickCategory = (key: CategoryType) => {
    setCategory(key);
    setSortDirection('desc');
  };
  const categoryTabs = [
    ...categories.map((cat) => ({ id: cat.id as CategoryType, label: t(cat.labelKey), icon: <cat.icon className="h-4 w-4" /> })),
  ];
  const phoneCategoryTabs = [
    ...categoryTabs.filter((tab) => tab.id === category),
    ...categoryTabs.filter((tab) => tab.id !== category),
  ];
  const pickPeriod = (key: LeaderboardPeriod) => {
    if (category === 'likes' && metric === 'rising' && key !== 'week') setMetric('posts');
    setTimePeriod(key); setShimmerKey(k => k + 1); setSortDirection('desc');
  };
  const mine = walletAddress && category === 'likes'
    ? personal(rankedEntries.filter(row => row.account.toLowerCase() === walletAddress.toLowerCase()), metric, t) : '';

  return (
    <div className="min-h-screen">
      <SEOHead
        title={_copy("copy.ae9fd67eae76", { defaultValue: "Leaderboard: Top Creators & Earners" })}
        description={_copy("copy.476be3b6b085", { defaultValue: "See who's leading on Riftn. Track top holders, biggest tippers, most followed creators, and trending accounts across all time periods." })}
        url="https://riftn.com/app/leaderboard"
        image="https://riftn.com/og/leaderboard.jpg"
        jsonLd={{ '@context': 'https://schema.org', '@type': 'WebPage', name: 'Riftn Leaderboard', url: 'https://riftn.com/app/leaderboard', description: _copy("copy.a9868171ff61", { defaultValue: "Track top token holders, tippers and creators on Riftn." }), isPartOf: { '@type': 'WebSite', name: 'Riftn', url: 'https://riftn.com' } }}
      />
      <h1 className="sr-only">{_copy("copy.f7a1332ec093", { defaultValue: "Riftn Leaderboard — Decentralised Social Media, Censorship Resistant & Freedom of Speech" })}</h1>
      <PageIsland
        icon={<BrandIcon src={trophyIcon} alt="" className="h-8 w-8 object-contain" />}
        title={t('leaderboard.title')}
        tabs={phone ? undefined : (
          <ScrollableTabs>
            <PageTabs<CategoryType>
              value={category}
              onChange={pickCategory}
              tabs={categoryTabs}
            />
          </ScrollableTabs>
        )}
      >
        {/* Affiliates: rank on people who joined or on link views */}
        {!phone && category === 'affiliates' && (
          <PageTabs<AffiliateMetric>
            size="sm"
            value={affiliateMetric}
            onChange={pickAffiliateMetric}
            tabs={affiliateMetricTabs}
          />
        )}
        {/* Live: rank on the longest single stream or on all live time */}
        {!phone && category === 'live' && (
          <PageTabs<LiveMetric> size="sm" value={liveMetric} onChange={pickLiveMetric} tabs={liveMetricTabs} />
        )}
        {/* Time Period Tabs + Sort Toggle */}
        {!phone && (
        <div className="flex items-center gap-2">
          <PageTabs
            size="sm"
            className="min-w-0 flex-1"
            value={timePeriod}
            onChange={pickPeriod}
            tabs={timePeriods.map((p) => ({ id: p.id, label: t(p.labelKey) }))}
          />
          <button
            type="button"
            data-kit-square
            onClick={() => setSortDirection(d => d === 'desc' ? 'asc' : 'desc')}
            className={cn('shrink-0', FOCUS_RING)}
            title={sortToggleLabel}
            aria-label={sortToggleLabel}
            aria-pressed={sortDirection === 'asc'}
          >
            {sortDirection === 'desc' ? <ArrowDown className="w-4 h-4" aria-hidden="true" /> : <ArrowUp className="w-4 h-4" aria-hidden="true" />}
          </button>
        </div>
        )}

        {/* Search + Refresh */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" aria-hidden="true" />
            <Input
              type="search"
              placeholder={t('leaderboard.searchUsers')}
              aria-label={t('leaderboard.searchUsers')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 bg-zinc-800 border-zinc-700 text-white placeholder:text-zinc-500 rounded-xl"
            />
          </div>
          {category === 'holdings' && (
            <button
              type="button"
              data-kit-square
              onClick={handleRefreshMe}
              disabled={isRefreshing || refreshCooldown}
              className={cn('h-10 w-10 shrink-0 disabled:opacity-40 disabled:cursor-not-allowed', FOCUS_RING)}
              title={refreshCooldown ? t('leaderboard.cooldownActive') : t('leaderboard.refreshPosition')}
              aria-label={refreshCooldown ? t('leaderboard.cooldownActive') : t('leaderboard.refreshPosition')}
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
          )}
        </div>
      </PageIsland>

      {phone && (
        <div data-leaderboard-phone-head className="space-y-2 px-3">
          <ScrollableTabs watch={category}>
            <PageTabs<CategoryType>
              key={category}
              value={category}
              onChange={pickCategory}
              tabs={phoneCategoryTabs}
            />
          </ScrollableTabs>
          {category === 'affiliates' && (
            <PageTabs<AffiliateMetric>
              size="sm"
              value={affiliateMetric}
              onChange={pickAffiliateMetric}
              tabs={affiliateMetricTabs}
            />
          )}
          {category === 'live' && (
            <PageTabs<LiveMetric> size="sm" value={liveMetric} onChange={pickLiveMetric} tabs={liveMetricTabs} />
          )}
          <PageTabs<LeaderboardPeriod>
            size="sm"
            value={timePeriod}
            onChange={pickPeriod}
            tabs={timePeriods.map((p) => ({ id: p.id, label: t(p.labelKey) }))}
          />
          <button
            type="button"
            onClick={() => setSortDirection(d => d === 'desc' ? 'asc' : 'desc')}
            data-kit-chip
            data-size="sm"
            className={cn('flex w-fit items-center gap-1', FOCUS_RING)}
            aria-pressed={sortDirection === 'asc'}
          >
            {sortDirection === 'desc' ? <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" /> : <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />}
            {sortToggleLabel}
          </button>
        </div>
      )}

      {/* Content */}
      <PageBody className={phone ? 'pt-1' : undefined}>
        {category === 'likes' && (
          <div className="mb-3 space-y-2 px-3">
            <ScrollableTabs watch={metric}>
              <PageTabs<Metric> value={metric} onChange={(next) => {
                setMetric(next); setSearchQuery(''); setSortDirection('desc');
                if (next === 'rising') setTimePeriod('week');
              }} tabs={(Object.keys(metrics) as Metric[]).map(id => ({ id, label: t(metrics[id]) }))} />
            </ScrollableTabs>
            {mine && <p className="text-sm font-semibold tabular-nums">{mine}</p>}
          </div>
        )}
        {isOgChallenge && (
          <div data-og-challenge-note data-kit-section className={cn('mb-3 bg-zinc-900 px-4 py-3 text-sm text-zinc-300', phone && 'mx-3')}>
            <p className="font-semibold text-white">{t('leaderboard.ogChallengeTitle', 'Bring back the OG holders')}</p>
            <p className="mt-1">{t('leaderboard.ogChallengeBody', 'Invite people who still hold tokens. When they join with your invite link and keep their tokens in their Riftn wallet, they count for you here.')}</p>
            <Link to="/app/affiliate" className={cn('mt-2 inline-block font-semibold text-white underline underline-offset-4', FOCUS_RING)}>
              {t('leaderboard.ogChallengeCta', 'Get your invite link')}
            </Link>
          </div>
        )}
        <div data-page-bento={phone ? undefined : true} data-kit-section={phone ? undefined : true} className={phone ? undefined : 'bg-zinc-900 overflow-hidden'}>
        {/* Loading State */}
        {listLoading && (
          <DeHubPageLoader minHeight="40vh" />
        )}

        {/* Error State */}
        {listError && (
          <LoadFailed icon="trophy" size="section" onRetry={isAffiliates ? refetchAffiliates : refetch} />
        )}

        {/* Empty State */}
        {!listLoading && !listError && entries.length === 0 && (
          <AppState
            icon="trophy"
            title={timePeriod !== 'all' && !searchQuery.trim()
              ? t('leaderboard.noDataForPeriod')
              : t('leaderboard.noUsersFound')}
            size="page"
          />
        )}

        {/* Table */}
        {!listLoading && !listError && entries.length > 0 && (
          <div role="table" aria-label={t('leaderboard.title')}>
            <div role="rowgroup">
              <div role="row" className="hidden sm:grid grid-cols-12 gap-4 px-4 sm:px-6 py-4 border-b border-zinc-800 text-zinc-500 text-sm font-medium">
                <div role="columnheader" className="col-span-1 text-center -ml-[5.5px]">{t('leaderboard.rank')}</div>
                <div role="columnheader" className="col-span-5">{t('leaderboard.user')}</div>
                <div role="columnheader" className="col-span-6 text-right">{valueHeading}</div>
              </div>
            </div>
            <div role="rowgroup">
            {visibleEntries.map((entry) => keepRow(entry.streamId || entry.account, [entry, ...rowsDrawnFrom], entries.length * 2 + 20, () => {
              const rank = entry.rank;
              if (category === 'likes') {
                const target = entry.streamId && entry.tokenId != null ? '/app/post/' + entry.tokenId
                  : entry.username ? profilePath(entry.username) : null;
                const move = entry.movement;
                const content = <>
                  <span role="cell" className="w-10 shrink-0 text-center tabular-nums">{rank}</span>
                  {entry.thumbnail ? <img src={entry.thumbnail} alt="" className="h-10 w-16 rounded-lg object-cover" />
                    : <LeaderboardUserAvatar avatarUrl={getAvatarUrl(entry)} fallbackSeed={entry.account} displayName={getDisplayName(entry)} size="md" />}
                  <div role="cell" className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{entry.title || getDisplayName(entry)}</p>
                    <p className="truncate text-xs text-zinc-400">{entry.detail || getHandle(entry)}</p>
                  </div>
                  <span role="cell" className="text-right font-semibold tabular-nums">
                    {scoreText(metric, entry.score ?? 0)}
                    {move != null && <small className={cn('block', move > 0 ? 'text-emerald-500' : move < 0 ? 'text-red-500' : 'text-zinc-400')}>
                      {move > 0 ? '↑ ' + move : move < 0 ? '↓ ' + -move : '—'}
                    </small>}
                  </span>
                </>;
                const props = { role: 'row', className: 'flex items-center gap-3 px-3 py-3 text-sm' };
                return target ? <Link key={entry.streamId || entry.account} to={target} data-item-menu={target} {...props}>{content}</Link>
                  : <div key={entry.account} {...props}>{content}</div>;
              }
              const hidden = isHidden(entry);
              const profileHref = entry.username ? profilePath(entry.username) : null;
              const displayName = getDisplayName(entry);
              const rowClass = cn(
                phone ? "flex items-center gap-2 px-1 py-3.5" : "grid grid-cols-12 gap-2 sm:gap-4 px-4 sm:px-6 py-4 transition-colors items-center",
                profileHref && "cursor-pointer",
                profileHref && (isLightTheme ? "hover:bg-zinc-100" : "hover:bg-zinc-800/50"),
                FOCUS_RING,
              );
              const rowContent = phone ? (
                <>
                  <div role="cell" className="flex w-9 shrink-0 items-center justify-center">
                    {rank <= 10 ? (
                      <div className="medal-shine-container h-7 w-7" style={{ '--medal-mask': `url(${MEDALS[rank - 1]})` } as React.CSSProperties}>
                        <img src={MEDALS[rank - 1]} alt={t('leaderboard.rankN', { rank })} className="relative h-7 w-7 object-contain" />
                        <div key={shimmerKey} className="medal-shine-overlay" />
                      </div>
                    ) : (
                      <span className="text-sm font-semibold tabular-nums text-zinc-400" aria-label={t('leaderboard.rankN', { rank })}>{rank}</span>
                    )}
                  </div>
                  <div role="cell" className="flex min-w-0 flex-1 items-center gap-3">
                    <LeaderboardUserAvatar avatarUrl={getAvatarUrl(entry)} fallbackSeed={entry.account} displayName={displayName} size="md" />
                    <div className="min-w-0">
                      <span className="flex min-w-0 items-baseline gap-1">
                        <span className="min-w-0 truncate text-sm font-semibold text-white">{displayName}</span>
                        <NameBadge address={entry.account} hidden={hidden} badgeBalance={entry.badgeBalance || entry.total} username={entry.username} />
                        {category === 'live' && entry.isLive && <OnAirTag label={t('leaderboard.live')} />}
                      </span>
                      <span className="block truncate text-xs text-zinc-500">{subline(entry)}</span>
                    </div>
                  </div>
                  <div role="cell" className={`shrink-0 ${showLinkViews ? "max-w-[45%] [overflow-wrap:anywhere]" : "whitespace-nowrap"} text-right text-sm font-bold tabular-nums ${valueTone(entry)}`}>
                    {category === 'ogChallenge' ? (() => {
                      const [holders, dhb] = ogValueParts(entry);
                      return (
                        <>
                          <span className="block">{formatCount(holders)}</span>
                          {dhb && <span className="block text-xs font-semibold text-zinc-400">{dhb}</span>}
                        </>
                      );
                    })() : formatDisplayValue(entry)}
                  </div>
                </>
              ) : (
                <>
                  {/* Rank */}
                  <div role="cell" className="col-span-2 sm:col-span-1 flex items-center justify-center -ml-[5.5px]">
                    {rank <= 10 ? (
                      <div
                        className={`medal-shine-container ${rank <= 3 ? 'w-12 h-12' : 'w-8 h-8'}`}
                        style={{ '--medal-mask': `url(${MEDALS[rank - 1]})` } as React.CSSProperties}
                      >
                        <img
                          src={MEDALS[rank - 1]}
                          alt={t('leaderboard.rankN', { rank })}
                          className={`${rank <= 3 ? 'w-12 h-12' : 'w-8 h-8'} object-contain relative`}
                        />
                        <div
                          key={shimmerKey}
                          className="medal-shine-overlay"
                        />
                      </div>
                    ) : (
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center text-sm font-bold ${getRankStyle(rank)}`}
                        aria-label={t('leaderboard.rankN', { rank })}
                      >
                        {rank}
                      </div>
                    )}
                  </div>

                  {/* User */}
                  <div role="cell" className="col-span-7 sm:col-span-5 flex items-center gap-3">
                    <LeaderboardUserAvatar
                      avatarUrl={getAvatarUrl(entry)}
                      fallbackSeed={entry.account}
                      displayName={displayName}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="inline-flex items-baseline gap-1 shrink min-w-0">
                          <span className="font-semibold text-white truncate">{displayName}</span>
                          <NameBadge address={entry.account} hidden={hidden} badgeBalance={entry.badgeBalance || entry.total} username={entry.username} />
                        </span>
                        {category === 'live' && entry.isLive && <OnAirTag label={t('leaderboard.live')} />}
                      </div>
                      <span className="block truncate text-zinc-500 text-sm">{subline(entry)}</span>
                    </div>
                  </div>

                  {/* Value */}
                  <div role="cell" className={`col-span-3 sm:col-span-6 text-right font-medium tabular-nums ${showLinkViews ? "[overflow-wrap:anywhere]" : ""} ${valueTone(entry)}`}>
                    {formatDisplayValue(entry)}
                  </div>
                </>
              );

              return profileHref ? (
                <Link
                  key={entry.account}
                  to={profileHref}
                  data-item-menu={profileHref}
                  role="row"
                  aria-label={`${t('leaderboard.rankN', { rank })} · ${displayName}`}
                  className={rowClass}
                >
                  {rowContent}
                </Link>
              ) : (
                <div key={entry.account} role="row" className={rowClass}>
                  {rowContent}
                </div>
              );
            }))}
            </div>
          </div>
        )}

        {/* Infinite scroll sentinel — only while there is more to load */}
        {!listLoading && !listError && hasMore && (
          <div ref={sentinelRef}><PageRowsLoading rows={2} round className="px-4 py-4" /></div>
        )}
      </div>
      </PageBody>

      <AuthPrompt isOpen={isAuthOpen} onClose={closeAuth} />
    </div>
  );
}

/** Marks someone who is on air right now. */
function OnAirTag({ label }: { label: string }) {
  return (
    <span data-keep-dark className="inline-flex shrink-0 items-center gap-1 self-center ms-1 rounded-[5px] bg-black/80 px-1.5 py-px text-[11px] font-bold text-white">
      <LiveDot className="size-[5px]" />
      {label}
    </span>
  );
}

/**
 * A category row wider than the screen: fades the edge that has more behind
 * it, so a phone can see the row swipes, and gives mouse users arrows to page
 * through it (a mouse wheel cannot scroll a row sideways).
 */
function ScrollableTabs({ children, watch }: { children: ReactNode; watch?: string }) {
  const { t } = useTranslation();
  const wrap = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const [canHover, setCanHover] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(hover: hover) and (pointer: fine)');
    const update = () => setCanHover(query.matches);
    update();
    query.addEventListener?.('change', update);
    return () => query.removeEventListener?.('change', update);
  }, []);
  useEffect(() => {
    const row = wrap.current?.querySelector<HTMLElement>('[data-kit-tabs]');
    if (!row) return;
    const check = () => {
      const max = row.scrollWidth - row.clientWidth;
      // RTL rows scroll from 0 down to -max.
      const rtl = getComputedStyle(row).direction === 'rtl';
      const fromStart = Math.abs(row.scrollLeft);
      const left = rtl ? max - fromStart > 2 : fromStart > 2;
      const right = rtl ? fromStart > 2 : max - fromStart > 2;
      setEdges((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
    };
    check();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(check);
    ro?.observe(row);
    row.addEventListener('scroll', check, { passive: true });
    return () => { ro?.disconnect(); row.removeEventListener('scroll', check); };
  }, [watch]);
  const nudge = (dir: -1 | 1) => {
    const row = wrap.current?.querySelector<HTMLElement>('[data-kit-tabs]');
    row?.scrollBy({ left: dir * Math.max(120, row.clientWidth * 0.7), behavior: 'smooth' });
  };
  const overflowing = edges.left || edges.right;
  // Touch screens get the fade; mouse screens get arrows instead, and no mask
  // over the desktop kit's frosted chips.
  const mask = canHover ? undefined : edges.left && edges.right
    ? 'linear-gradient(90deg, transparent, #000 28px, #000 calc(100% - 28px), transparent)'
    : edges.left
      ? 'linear-gradient(90deg, transparent, #000 28px)'
      : edges.right
        ? 'linear-gradient(90deg, #000 calc(100% - 28px), transparent)'
        : undefined;
  const arrow = (dir: -1 | 1) => (
    <button
      type="button"
      data-kit-square
      onClick={() => nudge(dir)}
      disabled={dir < 0 ? !edges.left : !edges.right}
      aria-label={dir < 0 ? t('common.previous') : t('common.next')}
      title={dir < 0 ? t('common.previous') : t('common.next')}
      className={cn('disabled:pointer-events-none disabled:opacity-45', FOCUS_RING)}
    >
      {dir < 0 ? <ChevronLeft className="h-4 w-4" aria-hidden="true" /> : <ChevronRight className="h-4 w-4" aria-hidden="true" />}
    </button>
  );
  return (
    <div ref={wrap} data-leaderboard-tabs-scroll className="flex min-w-0 items-center gap-1.5">
      {canHover && overflowing && arrow(-1)}
      <div className="min-w-0 flex-1" style={mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined}>{children}</div>
      {canHover && overflowing && arrow(1)}
    </div>
  );
}
