import { followSelection } from '@/lib/immersive-rail';
import { useImmersivePage } from '@/components/app/navigation/ImmersiveSearch';
import { translateCopy as _translateCopy } from '@/i18n/copy';

/**
 * Stats Page
 * ==========
 * Live visitor numbers for dehub.io, read from Cloudflare's edge analytics.
 *
 * Two things shape this page. First, it is a native middle-panel page like
 * Glossary or Careers — sticky `[data-feed-nav-outer]` header, `[data-page-bento]`
 * containers, and nothing but the app's own zinc/white classes, so every theme
 * (cosmic, hazy, swarms, lavalamp, winter, war, light, minimal) restyles it for
 * free through the rules already in index.css and styles/war-*.css.
 *
 * Second, it is meant to be checkable. Publishing traffic numbers is worth
 * nothing if readers have to take our word for them, so the page shows where
 * each figure comes from, links to the raw upstream response, and states
 * plainly what that does and does not prove. See ProvenancePanel below.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, ChevronDown, Globe } from "lucide-react";
import BarChart3 from "@/components/ui/cut-icons/stats";
import Check from "@/components/ui/cut-icons/check";
import Copy from "@/components/ui/cut-icons/copy";
import ExternalLink from "@/components/ui/cut-icons/open-externally";
import ShieldCheck from "@/components/ui/cut-icons/security";
import UserPlus from "@/components/ui/cut-icons/add-account";
import Users from "@/components/ui/cut-icons/communities";
import Agents from "@/components/ui/cut-icons/agents";


import { SEOHead } from '@/components/SEOHead';
import {
  useSiteStats,
  type SiteStats,
  type SiteStatsBreakdownDay,
  type SiteStatsResponse,
  type SiteStatsUnavailable,
} from '@/hooks/use-site-stats';
import { FinanceSection } from '@/components/app/stats/FinanceSection';
import { GroupHeading, ShareRow, StatTile } from '@/components/app/stats/StatsPieces';
import { Skeleton } from '@/components/ui/skeleton';
import { USER_STATS_ENDPOINT, useUserStats } from '@/hooks/use-user-stats';
import { DeveloperEcosystem } from '@/components/app/stats/DeveloperEcosystem';
import { GrowthOverview } from '@/components/app/stats/GrowthOverview';
import { useAgentStats } from '@/hooks/use-agent-stats';
import { cn } from '@/lib/utils';
import { ChartChange, CompareToggle, DateRangeInputs, TrendChart } from '@/components/app/charts/TrendChart';
import { lastIndexes, previousSlice, shiftDay, windowIndexes, type DayWindow } from '@/lib/chart-compare';
import '@/styles/chat-tabs.css';
import { PageBody, PageIsland, PageTabs } from '@/components/app/page-kit/PageKit';

import { formatCount as formatShortCount } from '@/lib/format-count';
type Range = '24h' | '3d' | '7d' | '30d' | '1y' | 'all' | 'custom';

/** Sections whose numbers are kept per day and so can follow any custom range. */
const CUSTOM_SECTIONS = ['traffic', 'infrastructure', 'community', 'activity'];

/**
 * The six ranges, and the resolution each one can actually be drawn at.
 *
 * Cloudflare refuses any hourly window wider than 3 days on this plan, so 24h
 * and 3d are the only hourly views that can exist — everything longer is daily.
 * `days: null` means all time: every day Cloudflare still retains.
 */
const RANGES: { key: Exclude<Range, 'custom'>; label: string; hourly: boolean; hours?: number; days?: number | null }[] = [
  { key: '24h', get label() { return _translateCopy("copy.f0514e8df841", { defaultValue: "24 hours" }); }, hourly: true, hours: 24 },
  { key: '3d', get label() { return _translateCopy("copy.360719440e92", { defaultValue: "3 days" }); }, hourly: true, hours: 72 },
  { key: '7d', get label() { return _translateCopy("copy.7f920bb639c9", { defaultValue: "7 days" }); }, hourly: false, days: 7 },
  { key: '30d', get label() { return _translateCopy("copy.ffd7280513ce", { defaultValue: "30 days" }); }, hourly: false, days: 30 },
  { key: '1y', get label() { return _translateCopy("copy.91647badc37b", { defaultValue: "1 year" }); }, hourly: false, days: 365 },
  { key: 'all', get label() { return _translateCopy("copy.9755c8d7d44a", { defaultValue: "All time" }); }, hourly: false, days: null },
];

function isUnavailable(res: SiteStatsResponse | undefined): res is SiteStatsUnavailable {
  return !!res && res.ok === false;
}

/** Total a set of per-day breakdown rows into range-wide countries/browsers. */
function aggregateBreakdown(rows: SiteStatsBreakdownDay[]) {
  const countries = new Map<string, number>();
  const browsers = new Map<string, number>();
  let requests = 0;
  let cachedRequests = 0;
  let encryptedRequests = 0;
  let threats = 0;

  for (const row of rows) {
    requests += row.requests;
    cachedRequests += row.cachedRequests;
    encryptedRequests += row.encryptedRequests;
    threats += row.threats;
    for (const c of row.countries) countries.set(c.code, (countries.get(c.code) ?? 0) + c.requests);
    for (const b of row.browsers) browsers.set(b.name, (browsers.get(b.name) ?? 0) + b.pageViews);
  }

  return {
    days: rows.length,
    countries: [...countries.entries()]
      .map(([code, requests]) => ({ code, requests }))
      .sort((a, b) => b.requests - a.requests)
      .slice(0, 10),
    browsers: [...browsers.entries()]
      .map(([name, pageViews]) => ({ name, pageViews }))
      .sort((a, b) => b.pageViews - a.pageViews)
      .slice(0, 6),
    security: { requests, cachedRequests, encryptedRequests, threats },
  };
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

function formatCount(n: number | null | undefined): string {
  if (n == null) return '—';
  return formatShortCount(n);
}

function formatCompact(n: number | null | undefined): string {
  if (n == null) return '—';
  return formatShortCount(n);
}

function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value < 10 && unit > 0 ? 1 : 0)} ${units[unit]}`;
}

function formatDayLabel(iso: string): string {
  const [, month, day] = iso.split('-');
  return `${parseInt(day, 10)}/${parseInt(month, 10)}`;
}

/**
 * UTC, not local time. Cloudflare buckets days and hours in UTC, so rendering
 * hours in the viewer's zone would put the hourly chart and the "today" figures
 * on different clocks. Every time on this page is labelled UTC for that reason.
 */
function formatHourLabel(iso: string): string {
  return `${String(new Date(iso).getUTCHours()).padStart(2, '0')}:00`;
}

/** Full day for the chart's hover label, in UTC like everything else here. */
function formatFullDay(iso: string, locale?: string): string {
  try {
    return new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  } catch {
    return iso.slice(0, 10);
  }
}

function formatFullHour(iso: string, locale?: string): string {
  return `${formatFullDay(iso, locale)} ${formatHourLabel(iso)} UTC`;
}

/** Regional-indicator flag for an ISO-3166 alpha-2 code. */
function countryFlag(code: string): string {
  if (!/^[A-Z]{2}$/.test(code)) return '🏳️';
  return String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

/**
 * Intl.DisplayNames is missing on older WebViews, and constructing it at module
 * scope would throw before the page ever renders. Build it lazily and fall back
 * to the raw country code, which is still readable next to its flag.
 */
let countryNames: Intl.DisplayNames | null | undefined;
function countryName(code: string): string {
  if (countryNames === undefined) {
    try {
      countryNames = new Intl.DisplayNames(['en'], { type: 'region' });
    } catch {
      countryNames = null;
    }
  }
  try {
    return countryNames?.of(code) ?? code;
  } catch {
    return code;
  }
}

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

/**
 * The newest bucket on every chart is still filling up — today so far, or this
 * hour so far — so plotted raw it falls off a cliff every midnight. Instead it
 * is topped up with the previous bucket's pace for the share of the bucket not
 * yet elapsed: equal to yesterday at 00:00, today's real count by 23:59. The
 * tiles keep raw counts.
 */
function smoothLiveTail<T extends Record<string, unknown>>(
  rows: T[],
  keys: string[],
  lastBucketStart: number,
  bucketMs: number,
): T[] {
  const last = rows.length - 1;
  if (last < 1) return rows;
  const remaining = 1 - (Date.now() - lastBucketStart) / bucketMs;
  if (!(remaining > 0 && remaining <= 1)) return rows;
  const prev = rows[last - 1];
  const next: Record<string, unknown> = { ...rows[last], estimated: true };
  for (const key of keys) {
    const now = next[key];
    const before = prev[key];
    if (typeof now === 'number' && typeof before === 'number') {
      next[key] = Math.round(now + before * remaining);
    }
  }
  return [...rows.slice(0, last), next as T];
}

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

function dayStart(date: string | undefined): number {
  return date ? Date.parse(`${date}T00:00:00Z`) : NaN;
}

/** Chart rows. */
function visitorSeries<T extends { visitors: number; pageViews: number; estimated?: boolean }>(
  rows: T[],
  label: (row: T) => string,
) {
  return rows.map((row) => ({
    label: label(row),
    visitors: row.visitors,
    estimated: !!row.estimated,
    pageViews: row.pageViews,
  }));
}

/**
 * Where the numbers come from — the part that makes the rest worth reading.
 *
 * Deliberately unglamorous and specific. It names the dataset, shows the exact
 * query that ran, links to Cloudflare's untouched reply, and ends by saying
 * what this evidence cannot do. Overclaiming here would undo the point.
 */
function ProvenancePanel({ stats }: { stats: SiteStats }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const { provenance } = stats;

  const copyQuery = async () => {
    try {
      await navigator.clipboard.writeText(provenance.queries.daily);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked (insecure context / permission) — the query is on
      // screen and selectable either way, so there is nothing to recover.
    }
  };

  return (
    <div data-page-bento data-kit-section className="bg-zinc-900 border border-zinc-800">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-3 px-4 py-3 text-left"
      >
        <ShieldCheck className="w-4 h-4 text-zinc-400 shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold text-white">
            {t('stats.proof.title', 'Where these numbers come from')}
          </div>
          <div className="text-xs text-zinc-500">
            {t('stats.proof.subtitle', 'Measured by Cloudflare, not by this page')}
          </div>
        </div>
        <ChevronDown
          className={cn('w-4 h-4 text-zinc-500 transition-transform shrink-0', open && 'rotate-180')}
        />
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-4 border-t border-zinc-800 pt-4">
          <div className="space-y-3 text-sm text-zinc-400 leading-relaxed">
            <p>
              {t(
                'stats.proof.edge',
                'Every request to dehub.io passes through Cloudflare before it reaches our servers. These counts are Cloudflare’s own aggregation of that traffic, the same figures our dashboard shows. They are not collected by a script in your browser, so nothing on this page can inflate them, and blocking trackers does not change them.',
              )}
            </p>
            <p>
              {t(
                'stats.proof.live',
                'The page reads them live. Loading /stats calls our endpoint, which queries Cloudflare’s Analytics API at that moment and caches the answer for 60 seconds.',
              )}
            </p>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs">
            {[
              { k: t('stats.proof.source', 'Source'), v: provenance.source },
              { k: t('stats.proof.datasets', 'Datasets'), v: provenance.datasets.join(', ') },
              { k: t('stats.proof.zone', 'Zone'), v: provenance.zoneTag },
              { k: t('stats.proof.ray', 'Cloudflare ray ID'), v: provenance.cfRay.daily ?? '—' },
              { k: t('stats.proof.fetched', 'Fetched at'), v: new Date(stats.fetchedAt).toUTCString() },
            ].map((row) => (
              <div key={row.k} className="flex gap-2 min-w-0">
                <dt className="text-zinc-500 shrink-0">{row.k}</dt>
                <dd className="text-zinc-300 font-mono truncate">{row.v}</dd>
              </div>
            ))}
          </dl>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs text-zinc-500">
                {t('stats.proof.query', 'The exact query behind the chart')}
              </span>
              <button
                type="button"
                onClick={copyQuery}
                className="flex items-center gap-1 text-xs text-zinc-400 hover:text-white transition-colors"
              >
                {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copied ? t('stats.proof.copied', 'Copied') : t('stats.proof.copy', 'Copy')}
              </button>
            </div>
            <pre
              data-keep-dark
              className="text-[11px] leading-relaxed text-zinc-300 bg-zinc-950 border border-zinc-800 rounded-xl p-3 overflow-x-auto"
            >
              <code>{provenance.queries.daily}</code>
            </pre>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href="/api/stats"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-zinc-300 hover:text-white bg-zinc-800/50 hover:bg-zinc-800 border border-zinc-800 rounded-lg px-3 py-1.5 transition-colors"
            >
              <ExternalLink className="w-3 h-3" />
              {t('stats.proof.openEndpoint', 'Open /api/stats')}
            </a>
            <a
              href={provenance.rawUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-zinc-300 hover:text-white bg-zinc-800/50 hover:bg-zinc-800 border border-zinc-800 rounded-lg px-3 py-1.5 transition-colors"
            >
              <ExternalLink className="w-3 h-3" />
              {t('stats.proof.openRaw', 'Cloudflare’s untouched reply')}
            </a>
          </div>

          <p className="text-xs text-zinc-500 leading-relaxed border-t border-zinc-800 pt-3">
            {t(
              'stats.proof.limits',
              'What this shows, and what it does not: you can see that the figures come from Cloudflare’s aggregation rather than from our application code, and that the query published here is the one that runs. It is not trustless. We hold the API token, and Cloudflare offers no public read of a zone’s analytics. Anyone with their own Cloudflare zone can run the identical query against it and confirm the shape.',
            )}
          </p>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Community
// ---------------------------------------------------------------------------

/**
 * How many days of member history each range draws.
 *
 * The platform records the day somebody joined, not the hour, so the two hourly
 * ranges have nothing hourly to show. Rather than draw one lonely point they
 * fall back to a fortnight, and the card states the span it actually covers
 * instead of borrowing the tab's label.
 */
function communityWindowDays(range: Range): number | null {
  if (range === 'all' || range === 'custom') return null;
  if (range === '1y') return 365;
  if (range === '30d') return 30;
  if (range === '7d') return 7;
  return 14;
}

/**
 * All time spans years, and `27/8` repeats once a year — so a chart that wide
 * gets month/year ticks instead. The tooltip always carries the full date, so
 * no reading of the chart depends on the tick alone.
 */
function formatSpanLabel(iso: string, spanDays: number): string {
  if (spanDays > 370) {
    const [year, month] = iso.split('-');
    return `${parseInt(month, 10)}/${year.slice(2)}`;
  }
  return formatDayLabel(iso);
}

/**
 * Tooltip for the community charts: the full date, then each drawn series by
 * name. `newLabel` adds the day's signups, which are in the data but not drawn
 * — putting them on the axis would need a second scale for a number two orders
 * of magnitude smaller than the curve they belong to.
 */
function CommunityTooltip({
  active,
  payload,
  newLabel,
}: {
  active?: boolean;
  payload?: { value: number | null; name?: string; dataKey?: string; payload: { date: string; newUsers?: number } }[];
  newLabel?: string;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  const entries = payload.filter((entry) => entry.value != null);
  return (
    <div data-glass-tooltip className="rounded-xl px-3 py-2">
      <div className="text-[11px] opacity-80 mb-1">{row.date}</div>
      {entries.map((entry) => (
        <div key={entry.name} className="text-xs tabular-nums">
          {formatCount(entry.value)} <span className="opacity-80">{entry.name}</span>
        </div>
      ))}
      {newLabel && row.newUsers != null && (
        <div className="text-xs tabular-nums">
          +{formatCount(row.newUsers)} <span className="opacity-80">{newLabel}</span>
        </div>
      )}
    </div>
  );
}

/**
 * Who is actually here, as opposed to how much traffic arrived.
 *
 * Same counts and the same growth arithmetic as the admin dashboard, read from
 * a public endpoint so the figure on this page and the figure in godmode cannot
 * drift apart. It renders nothing at all when that endpoint is unreachable —
 * the traffic half of the page stands on its own, and a permanent error card
 * for a section nobody asked to see would be noise.
 */
/** Monthly at the back, daily in front, so each smaller group sits inside the
 *  bigger one. Fixed hues read on every theme, light or dark. */
const ACTIVE_LAYERS = [
  { key: 'monthly', color: '#7c5cff', fill: 0.15, labelKey: 'stats.community.thisMonth', fallback: 'This month', legendKey: 'stats.community.layerMonthly', legendFallback: 'Monthly' },
  { key: 'weekly', color: '#3aa0ff', fill: 0.2, labelKey: 'stats.community.thisWeek', fallback: 'This week', legendKey: 'stats.community.layerWeekly', legendFallback: 'Weekly' },
  { key: 'daily', color: '#3ecf8e', fill: 0.3, labelKey: 'stats.community.today', fallback: 'Today', legendKey: 'stats.community.layerDaily', legendFallback: 'Daily' },
] as const;

function CommunitySection({ range, custom, section }: { range: Range; custom: DayWindow; section: string }) {
  // Overview is the missions board alone; every block here has its own tab.
  const show = (id: string) => section === id;
  const { t } = useTranslation();
  const { data: stats } = useUserStats();
  const { data: agentStats } = useAgentStats();

  const windowDays = communityWindowDays(range);

  const view = useMemo(() => {
    if (!stats) return null;
    const all = stats.history.days;
    const days = range === 'custom'
      ? all.filter((d) => d.date >= custom.from && d.date <= custom.to)
      : windowDays == null ? all : all.slice(-windowDays);
    const span = days.length;

    return {
      span,
      members: days.map((d) => ({
        date: d.date,
        label: formatSpanLabel(d.date, span),
        total: d.total,
        newUsers: d.newUsers,
      })),
      // Days before the recorder first ran carry no active figures, and are
      // dropped rather than drawn as zero — nobody being here and nobody
      // having counted are not the same thing.
      // Only `daily` resets at midnight; weekly and monthly are rolling
      // windows that never drop, so topping them up would inflate them.
      // Labelled by its own length, not the members span: active history is
      // much shorter, and month-only labels repeated the same month.
      active: smoothLiveTail(
        days
          .filter((d) => d.activeDaily != null)
          .map((d, _i, recorded) => ({
            date: d.date,
            label: formatSpanLabel(d.date, recorded.length),
            daily: d.activeDaily,
            weekly: d.activeWeekly,
            monthly: d.activeMonthly,
          })),
        ['daily'],
        dayStart(days[days.length - 1]?.date),
        DAY_MS,
      ),
    };
  }, [stats, windowDays, range, custom]);

  if (!stats || !view) return null;

  const { totals, active, newUsers, growth, history, provenance } = stats;
  const membersLabel = t('stats.community.members', 'Members');
  const newMembersLabel = t('stats.community.newMembers', 'New members');
  const activeLabel = t('stats.community.active', 'Active registered users');
  const todayLabel = t('stats.community.today', 'Today');
  const weekLabel = 'Last 7 days';
  const monthLabel = 'Last 30 days';
  const windowHint =
    range === 'custom'
      ? t('postStats.rangeTitleCustom', { from: formatDayLabel(custom.from), to: formatDayLabel(custom.to) })
      : windowDays == null
      ? t('stats.community.allTime', 'All time')
      : t('stats.countries.window', 'last {{days}} days', { days: view.span });

  const activeTiles = [
    {
      key: 'today',
      label: todayLabel,
      value: active.daily,
      hint: t('stats.tile.soFarToday', 'so far today, UTC'),
    },
    {
      key: 'week',
      label: weekLabel,
      value: active.weekly,
      hint: t('stats.countries.window', 'last {{days}} days', { days: 7 }),
    },
    {
      key: 'month',
      label: monthLabel,
      value: active.monthly,
      hint: t('stats.countries.window', 'last {{days}} days', { days: 30 }),
    },
    {
      key: 'stickiness',
      label: t('stats.community.stickiness', 'Stickiness'),
      value: null,
      display: active.monthly > 0 ? `${Math.round((active.daily / active.monthly) * 100)}%` : '–',
      hint: t('stats.community.stickinessHint', 'today ÷ last 30 days'),
    },
  ];

  const periods = [
    { key: 'today', label: todayLabel, value: newUsers.today },
    { key: 'week', label: t('stats.community.thisWeek', 'This week'), value: newUsers.thisWeek },
    { key: 'month', label: t('stats.community.thisMonth', 'This month'), value: newUsers.thisMonth },
    { key: 'year', label: t('stats.community.thisYear', 'This year'), value: newUsers.thisYear },
    { key: 'all', label: t('stats.community.allTime', 'All time'), value: newUsers.allTime },
  ];

  return (
    <>
      {show('community') && <>
      {/* One heading for the whole community half, then plain tile grids under
          it — the same shape the traffic half uses, rather than a card whose
          two halves were a big number and a cramped three-up cluster. */}
      <GroupHeading
        icon={Users}
        title={t('stats.community.title', 'Community')}
        href={USER_STATS_ENDPOINT}
        hrefLabel="/api/stats/users"
      />

      {/* Members leads on its own row: it is the headline figure, and every
          tile under it counts some slice of it. */}
      <div data-page-bento data-kit-section className="bg-zinc-900 border border-zinc-800 px-4 py-4">
        <div className="flex items-end justify-between gap-3 flex-wrap">
          <div>
            <div className="text-[11px] uppercase tracking-wide text-zinc-500">{membersLabel}</div>
            <div className="text-3xl sm:text-4xl font-bold text-white tabular-nums mt-0.5">
              {formatCount(totals.total)}
            </div>
          </div>
          {growth.monthly != null && (
            <div className="text-xs text-zinc-400 tabular-nums pb-1">
              {t('stats.community.growth', '+{{percent}}% this month', {
                percent: growth.monthly,
              })}
            </div>
          )}
        </div>
      </div>

      </>}
      {show('activity') && <>
      {/* Active gets its own heading and its own full-width row. It was
          previously wedged into the right half of the members card at a
          smaller type scale than any comparable figure on the page. */}
      <GroupHeading icon={Activity} title={activeLabel} />
      <p className="px-1 text-xs text-zinc-400">{t('statsGrowth.estimateNote')}</p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
        {activeTiles.map((tile) => (
          <StatTile
            key={tile.key}
            label={tile.label}
            value={'display' in tile && tile.display ? tile.display : formatCount(tile.value ?? 0)}
            hint={tile.hint}
          />
        ))}
      </div>

      </>}
      {show('community') && <>
      {/* New members by period — the same five figures the admin panel shows. */}
      <GroupHeading
        icon={UserPlus}
        title={newMembersLabel}
        titleHref="/app/explore#new-members"
        titleLabel={t('stats.community.openNewMembers', 'Open the new members list')}
        actionHref="/app/explore#new-members"
        actionLabel={t('stats.community.viewMembers', 'View members')}
      />
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 sm:gap-3">
        {periods.map((p) => (
          <StatTile key={p.key} label={p.label} value={formatCount(p.value)} />
        ))}
      </div>

      </>}
      {show('developers') && <DeveloperEcosystem>
      {/* Agents people have made at /app/agents that log in over MCP. Active
          means the agent called a tool in that window. */}
      {agentStats && (
        <>
          <GroupHeading
            icon={Agents}
            title={t('stats.agents.title', 'MCP agents')}
            titleHref="/app/agents"
            titleLabel={t('stats.agents.open', 'Open agents')}
            actionHref="/app/agents"
            actionLabel={t('stats.agents.view', 'View agents')}
          />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
            <StatTile
              label={t('stats.agents.total', 'Total')}
              value={formatCount(agentStats.total)}
              hint={t('stats.agents.totalHint', 'made so far')}
            />
            <StatTile
              label={weekLabel}
              value={formatCount(agentStats.activeWeek)}
              hint={t('stats.agents.activeHint', 'active, last {{days}} days', { days: 7 })}
            />
            <StatTile
              label={monthLabel}
              value={formatCount(agentStats.activeMonth)}
              hint={t('stats.agents.activeHint', 'active, last {{days}} days', { days: 30 })}
            />
            <StatTile
              label={t('stats.agents.everUsed', 'Ever used')}
              value={formatCount(agentStats.everUsed)}
              hint={t('stats.agents.everUsedHint', 'called a tool at least once')}
            />
          </div>
        </>
      )}
      </DeveloperEcosystem>}
      {show('community') && <>
      {/* The growth curve. Same currentColor treatment as the traffic chart, so
          every theme restyles it without a per-theme branch. */}
      <div data-page-bento data-kit-section className="bg-zinc-900 border border-zinc-800 p-4">
        <div className="flex items-baseline justify-between mb-3">
          <span className="text-sm font-semibold text-white">
            {t('stats.community.chartMembers', 'Members over time')}
          </span>
          <span className="text-[11px] text-zinc-500">{windowHint}</span>
        </div>
        {view.members.length === 0 ? (
          <div className="flex items-center justify-center h-44 text-zinc-500 text-sm">
            {t('stats.chart.empty', 'No data for this window yet')}
          </div>
        ) : (
          <div className="text-white">
            <ResponsiveContainer width="100%" height={180}>
              <AreaChart data={view.members} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="statsMembersFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="currentColor" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="currentColor" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: 'currentColor', opacity: 0.45 }}
                  tickLine={false}
                  axisLine={false}
                  interval="preserveStartEnd"
                  minTickGap={16}
                />
                {/* The curve sits on top of a historic baseline, so a zero-based
                    axis would flatten a fortnight of real movement into one
                    thick line. The padding keeps a flat window from collapsing
                    into a degenerate domain. */}
                <YAxis
                  tick={{ fontSize: 10, fill: 'currentColor', opacity: 0.45 }}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                  domain={['dataMin - 1', 'dataMax + 1']}
                  width={44}
                  tickFormatter={(v: number) => formatCompact(v)}
                />
                <Tooltip
                  content={<CommunityTooltip newLabel={newMembersLabel} />}
                  cursor={{ stroke: 'currentColor', strokeOpacity: 0.15 }}
                />
                <Area
                  type="monotone"
                  dataKey="total"
                  name={membersLabel}
                  stroke="currentColor"
                  strokeWidth={2}
                  fill="url(#statsMembersFill)"
                  dot={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      </>}
      {show('activity') && <>
      {/* Active people: daily, weekly and monthly as three layers, the same
          chart admin shows. Days before live recording are recounted from the
          activity log by the API, never estimated. */}
      <div data-page-bento data-kit-section className="bg-zinc-900 border border-zinc-800 p-4">
        <div className="flex items-baseline justify-between mb-3 gap-2">
          <span className="text-sm font-semibold text-white">
            {t('stats.community.chartActive', 'Active registered users')}
          </span>
          {history.activeSince && (
            <span className="text-[11px] text-zinc-500 truncate">
              {t('stats.community.recordingSince', 'recorded since {{date}}', {
                date: history.activeSince,
              })}
            </span>
          )}
        </div>
        {view.active.length === 0 ? (
          <div className="flex items-center justify-center h-44 text-zinc-500 text-sm text-center px-4">
            {t('stats.chart.empty', 'No data for this window yet')}
          </div>
        ) : (
          <div className="text-white">
            <ResponsiveContainer width="100%" height={180}>
              <AreaChart data={view.active} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.08} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: 'currentColor', opacity: 0.45 }}
                  tickLine={false}
                  axisLine={false}
                  interval="preserveStartEnd"
                  minTickGap={16}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: 'currentColor', opacity: 0.45 }}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                  width={44}
                  tickFormatter={(v: number) => formatCompact(v)}
                />
                <Tooltip
                  content={<CommunityTooltip />}
                  cursor={{ stroke: 'currentColor', strokeOpacity: 0.15 }}
                />
                {ACTIVE_LAYERS.map((layer) => (
                  <Area
                    key={layer.key}
                    type="monotone"
                    dataKey={layer.key}
                    name={t(layer.labelKey, layer.fallback)}
                    stroke={layer.color}
                    strokeWidth={2}
                    fill={layer.color}
                    fillOpacity={layer.fill}
                    dot={view.active.length < 3}
                    isAnimationActive={false}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 text-[11px] text-zinc-400">
              {[...ACTIVE_LAYERS].reverse().map((layer) => (
                <span key={layer.key} className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ background: layer.color }} />
                  {t(layer.legendKey, layer.legendFallback)}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      </>}
      {/* What each of these is a count of, in the endpoint's own words — the
          same reason the traffic half publishes its query. */}
      <div data-page-bento data-kit-section className="bg-zinc-900 border border-zinc-800 p-4">
        <ul className="space-y-2 text-xs text-zinc-400 leading-relaxed">
          <li>
            <span className="text-zinc-300">{membersLabel}</span>: {t('stats.definitions.members', 'Every account on Riftn, counted once.')}
          </li>
          <li>
            <span className="text-zinc-300">{activeLabel}</span>: {provenance.activeDefinition}
          </li>
        </ul>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

const sections = [
  ['overview', 'Overview'], ['community', 'Community & Growth'], ['activity', 'Activity & Retention'],
  ['finance', 'Financial Transparency'], ['traffic', 'Traffic & Acquisition'],
  ['developers', 'AI & Developer Ecosystem'], ['infrastructure', 'Infrastructure & Security'],
  ['methodology', 'Historical Records & Methodology'],
];

function readSection() {
  const key = new URLSearchParams(window.location.search).get('section');
  return sections.find(([id]) => id === key)?.[0] ?? 'overview';
}

/** Translations open with a dash from when the term had none after it. */
const plainDefinition = (text: string) => text.replace(/^\s*[—–:-]\s*/, '').replace(/^./, (first) => first.toUpperCase());

export default function StatsPage() {
  const immersive = useImmersivePage();
  const sectionStrip = useRef<HTMLElement>(null);
  useEffect(() => {
    const row = sectionStrip.current;
    if (!row) return;
    const stop = followSelection(row, row, 8);
    if (!immersive) return stop;
    const heading = row.closest('[data-im-stats]')?.querySelector<HTMLElement>('[data-im-heading]');
    if (!heading || typeof ResizeObserver === 'undefined') return stop;
    const align = () => {
      const style = getComputedStyle(heading);
      const bottom = style.position === 'sticky' ? (parseFloat(style.top) || 0) + heading.offsetHeight : 0;
      row.style.top = bottom + 'px';
    };
    const observer = new ResizeObserver(align);
    observer.observe(heading);
    align();
    return () => { stop(); observer.disconnect(); row.style.removeProperty('top'); };
  }, [immersive]);

  const { t, i18n } = useTranslation();
  const [range, setRange] = useState<Range>('all');
  const [custom, setCustom] = useState<DayWindow>(() => ({ from: shiftDay(new Date().toISOString().slice(0, 10), -29), to: new Date().toISOString().slice(0, 10) }));
  const [compare, setCompare] = useState(false);

  const [section, setSection] = useState(readSection);
  const navTopRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sync = () => setSection(readSection());
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);
  const community = useUserStats();
  const { data, isLoading, isError } = useSiteStats();
  const stats: SiteStats | null = data && data.ok ? data : null;
  const unavailable = isUnavailable(data) ? data : null;
  // Overview is the missions board and nothing else: everything below it
  // already has its own tab, so stacking it there only repeated those tabs.
  const overview = section === 'overview';
  const edge = ['traffic', 'infrastructure', 'methodology'].includes(section);
  const people = ['community', 'activity', 'developers'].includes(section);
  const show = (id: string) => section === id;
  // Custom is offered only where the numbers are kept per day; elsewhere
  // (Finance's ledger reads fixed windows) it reads as the last 30 days.
  const customOk = CUSTOM_SECTIONS.includes(section);
  const shownRange: Range = range === 'custom' && !customOk ? '30d' : range;

  /**
   * Everything on the page below the header derives from the selected range,
   * sliced out of the single payload the endpoint returns. No refetch on
   * switch, and every figure comes from the rows the chart is drawing.
   */
  const view = useMemo(() => {
    if (!stats) return null;
    const cfg = shownRange === 'custom' ? null : RANGES.find((r) => r.key === shownRange) ?? RANGES[0];
    const sum = <T,>(rows: T[], pick: (row: T) => number) => rows.reduce((a, r) => a + pick(r), 0);
    const avg = (list: number[]) => (list.length ? sum(list, (v) => v) / list.length : 0);
    const locale = i18n.language;

    if (cfg?.hourly) {
      const [start, end] = lastIndexes(stats.hourly.length, cfg.hours ?? 24);
      const buckets = stats.hourly.slice(start, end);
      const peak = buckets.length
        ? buckets.reduce((best, h) => (h.visitors > best.visitors ? h : best))
        : null;
      // Hourly history only reaches back 72 hours, so 3 days has nothing before it.
      const prevVisitors = previousSlice(stats.hourly.map((h) => h.visitors), start, end);
      const prevPageViews = previousSlice(stats.hourly.map((h) => h.pageViews), start, end);
      const prevHours = prevVisitors ? stats.hourly.slice(start - (end - start), start) : [];
      // Breakdown rows are daily, so an hourly range takes the days it spans.
      const breakdownRows = stats.breakdown.slice(-Math.max(1, Math.ceil((cfg.hours ?? 24) / 24)));
      const chart = smoothLiveTail(
        visitorSeries(buckets, (h) => formatHourLabel(h.hour)),
        ['visitors'],
        Date.parse(buckets[buckets.length - 1]?.hour ?? ''),
        HOUR_MS,
      );
      return {
        hourly: true,
        buckets: buckets.length,
        chart,
        titles: buckets.map((h) => formatFullHour(h.hour, locale)),
        prevVisitors,
        prevTitles: prevHours.map((h) => formatFullHour(h.hour, locale)),
        avgVisitors: avg(chart.map((r) => r.visitors)),
        prevAvgVisitors: prevVisitors ? avg(prevVisitors) : null,
        prevPageViews: prevPageViews ? sum(prevPageViews, (v) => v) : null,
        pageViews: sum(buckets, (h) => h.pageViews),
        requests: sum(buckets, (h) => h.requests),
        bytes: null as number | null,
        peakLabel: 'hour',
        peakValue: peak?.visitors ?? null,
        peakWhen: peak ? formatHourLabel(peak.hour) : null,
        breakdown: aggregateBreakdown(breakdownRows),
      };
    }

    const dates = stats.daily.map((d) => d.date);
    const [start, end] = cfg
      ? lastIndexes(stats.daily.length, cfg.days ?? null)
      : windowIndexes(dates, custom) ?? ([stats.daily.length, stats.daily.length] as [number, number]);
    const days = stats.daily.slice(start, end);
    const peak = days.length ? days.reduce((best, d) => (d.visitors > best.visitors ? d : best)) : null;
    const breakdownRows = cfg
      ? cfg.days == null ? stats.breakdown : stats.breakdown.slice(-cfg.days)
      : stats.breakdown.filter((r) => r.date >= custom.from && r.date <= custom.to);
    const allTime = cfg != null && cfg.days == null;
    const prevVisitors = allTime ? null : previousSlice(stats.daily.map((d) => d.visitors), start, end);
    const prevPageViews = allTime ? null : previousSlice(stats.daily.map((d) => d.pageViews), start, end);
    const prevDays = prevVisitors ? stats.daily.slice(start - (end - start), start) : [];
    const chart = smoothLiveTail(
      visitorSeries(days, (d) => formatDayLabel(d.date)),
      ['visitors'],
      dayStart(days[days.length - 1]?.date),
      DAY_MS,
    );
    return {
      hourly: false,
      buckets: days.length,
      chart,
      titles: days.map((d) => formatFullDay(d.date, locale)),
      prevVisitors,
      prevTitles: prevDays.map((d) => formatFullDay(d.date, locale)),
      avgVisitors: avg(chart.map((r) => r.visitors)),
      prevAvgVisitors: prevVisitors ? avg(prevVisitors) : null,
      prevPageViews: prevPageViews ? sum(prevPageViews, (v) => v) : null,
      pageViews: sum(days, (d) => d.pageViews),
      requests: sum(days, (d) => d.requests),
      bytes: sum(days, (d) => d.bytes) as number | null,
      peakLabel: 'day',
      peakValue: peak?.visitors ?? null,
      peakWhen: peak ? formatDayLabel(peak.date) : null,
      breakdown: aggregateBreakdown(breakdownRows),
    };
  }, [stats, shownRange, custom, i18n.language]);

  const maxCountry = view?.breakdown.countries[0]?.requests ?? 0;
  const maxBrowser = view?.breakdown.browsers[0]?.pageViews ?? 0;
  const cachedPct = view && view.breakdown.security.requests > 0
    ? Math.round((view.breakdown.security.cachedRequests / view.breakdown.security.requests) * 100)
    : null;
  const today = stats?.daily.length ? stats.daily[stats.daily.length - 1] : null;

  return (
    <div data-im-stats={immersive || undefined} className="min-h-screen">
      <SEOHead
        title="RIFTN Insights"
        description={t('copy.e1110847f32e')}
        url="https://riftn.com/stats"
        image="https://riftn.com/og/stats.jpg"
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'Dataset',
          name: 'RIFTN Insights',
          description: t('copy.e1110847f32e'),
          url: 'https://riftn.com/stats',
          creator: { '@type': 'Organization', name: 'Riftn' },
          isAccessibleForFree: true,
        }}
      />
      <h1 className="sr-only">RIFTN Insights</h1>
      <PageIsland
        icon="stats"
        title="RIFTN Insights"
        subtitle="Public Platform & Ecosystem Analytics"
        tabs={(
          <PageTabs
            value={shownRange}
            onChange={setRange}
            variant="underline"
            pillUnderline
            followSelection
            tabs={[
              ...RANGES.map((r) => ({ id: r.key as Range, label: t(`stats.range.${r.key}`, r.label) })),
              ...(customOk ? [{ id: 'custom' as Range, label: t('earnings.custom') }] : []),
            ]}
          />
        )}
      />

      {/* At least a screen tall, so a short tab never pulls the page up
          under the reader when switching. */}
      <PageBody className="min-h-[100svh]">
        {/* Section row: plain labels, the open one lit by the thin glowing
            underline (chat-tabs.css), same as profile and Messages tabs. */}
        <div ref={navTopRef} aria-hidden data-stats-top className="h-0" />
        <nav ref={sectionStrip} aria-label="Insights sections" data-chat-tabs data-tabs-flush data-kit-flat-skip data-stats-sections
          // Pinned only on desktop. On phones the header pill comes and goes, so a
          // pinned row slid up over the cards and dropped back behind the pill.
          className={cn('scrollbar-hide z-10 flex overflow-x-auto border-b border-[color-mix(in_srgb,currentColor_10%,transparent)] px-1 pt-1 lg:bg-zinc-950',
            immersive ? 'sticky top-0 bg-zinc-950' : 'lg:sticky lg:top-0')}>
          {sections.map(([id, title]) => (
            <a key={id} href={'?section=' + id} data-chat-tab aria-selected={section === id}
              aria-current={section === id ? 'page' : undefined}
              onClick={event => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                if (section === id) return;
                window.history.pushState(window.history.state, '', event.currentTarget.href);
                // Keep the row where it is: only the row scrolls sideways, and the
                // page goes back to the top of the content if it was further down,
                // so the new tab never opens mid-way or jumps the window.
                const tab = event.currentTarget;
                const row = tab.parentElement;
                if (row) row.scrollTo({ left: tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2, behavior: 'smooth' });
                const top = navTopRef.current ? navTopRef.current.getBoundingClientRect().top + window.scrollY : 0;
                const offset = immersive && row ? parseFloat(row.style.top) || 0 : 0;
                if (window.scrollY > top - offset) window.scrollTo({ top: Math.max(0, top - offset), behavior: 'instant' as ScrollBehavior });
                setSection(id);
              }}>{title}</a>
          ))}
        </nav>
        {shownRange === 'custom' ? (
          <DateRangeInputs
            value={custom}
            onChange={setCustom}
            min={stats?.daily[0]?.date}
            max={stats?.daily[stats.daily.length - 1]?.date ?? new Date().toISOString().slice(0, 10)}
          />
        ) : null}
        {(people || overview) && !community.data && (
          community.isLoading ? <Skeleton className="h-64" /> :
            <button type="button" data-kit-button="quiet" onClick={() => community.refetch()}>{t('statsGrowth.retry')}</button>
        )}
        {overview && community.data && <GrowthOverview stats={community.data} />}
        {edge && <>
        {/* Same tiles and chart box as the loaded view, values blank, so the
            community half below never jumps when the traffic read lands. */}
        {isLoading && (
          <div aria-hidden className="contents">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
              {[
                t('stats.tile.visitorsToday', 'Visitors today'),
                t('stats.tile.peakDay', 'Busiest day'),
                t('stats.tile.pageViews', 'Page views'),
                t('stats.tile.served', 'Served'),
              ].map((label) => <StatTile key={label} label={label} value={'\u00a0'} hint={'\u00a0'} />)}
            </div>
            <div data-page-bento data-kit-section className="bg-zinc-900 border border-zinc-800 p-4">
              <div className="mb-3 h-5" />
              <Skeleton className="h-[180px] w-full rounded-xl" />
            </div>
          </div>
        )}

        {!isLoading && (isError || unavailable) && (
          <div data-page-bento data-kit-section className="bg-zinc-900 border border-zinc-800 px-4 py-8 text-center">
            <Activity className="w-6 h-6 text-zinc-600 mx-auto mb-3" />
            <p className="text-sm text-white font-medium">
              {t('stats.unavailable.title', 'Stats are not available right now')}
            </p>
            <p className="text-xs text-zinc-500 mt-1 max-w-md mx-auto leading-relaxed">
              {unavailable?.reason === 'unconfigured'
                ? t(
                    'stats.unavailable.unconfigured',
                    'The analytics endpoint has not been given its Cloudflare API token yet. Nothing is shown rather than a made-up number.',
                  )
                : t(
                    'stats.unavailable.error',
                    'We could not reach Cloudflare’s analytics API. Rather than show a stale or invented figure, this page shows nothing until the live read succeeds.',
                  )}
            </p>
          </div>
        )}

        {show('traffic') && stats && view && (
          <>
            {/* Headline numbers */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
              <StatTile
                label={today?.estimated ? 'Estimated visitors today' : t('stats.tile.visitorsToday', 'Visitors today')}
                value={formatCount(today?.visitors)}
                hint={t('stats.tile.soFarToday', 'so far today, UTC')}
              />
              {/* The busiest single bucket, never a summed "visitors in range"
                  figure: adding overlapping unique counts would count one person
                  once per bucket they appeared in. This is a number Cloudflare
                  actually measures. */}
              <StatTile
                label={
                  view.hourly
                    ? t('stats.tile.peakHour', 'Busiest hour')
                    : t('stats.tile.peakDay', 'Busiest day')
                }
                value={formatCount(view.peakValue)}
                hint={
                  view.peakWhen
                    ? view.hourly
                      ? t('stats.tile.peakAtHour', 'at {{when}} UTC', { when: view.peakWhen })
                      : t('stats.tile.peakOnDay', 'on {{when}}', { when: view.peakWhen })
                    : t('stats.tile.inRange', 'in this range')
                }
              />
              {/* Labelled with the buckets actually returned, not the ones
                  requested — the zone is younger than the longer windows, so a
                  hardcoded span would overstate what these totals cover. */}
              <StatTile
                label={t('stats.tile.pageViews', 'Page views')}
                value={formatCompact(view.pageViews)}
                change={<ChartChange now={view.pageViews} before={view.prevPageViews} format={formatCompact} className="text-[11px]" />}
                hint={
                  view.hourly
                    ? t('stats.tile.overHours', 'over {{count}}h', { count: view.buckets })
                    : view.buckets === 1
                      ? t('stats.tile.overDay', 'over 1 day')
                      : t('stats.tile.overDays', 'over {{count}} days', { count: view.buckets })
                }
              />
              <StatTile
                label={view.bytes == null ? t('stats.tile.requestsLabel', 'Requests') : t('stats.tile.served', 'Served')}
                value={view.bytes == null ? formatCompact(view.requests) : formatBytes(view.bytes)}
                hint={t('stats.tile.requests', '{{requests}} requests', {
                  requests: formatCompact(view.requests),
                })}
              />
            </div>

            {/* Traffic over time. Fill and stroke are currentColor, inherited
                from the wrapper's text-white — which light and minimal remap to
                ink, so the chart follows the theme with no per-theme branch. */}
            <div data-page-bento data-kit-section className="bg-zinc-900 border border-zinc-800 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <div className="min-w-0">
                  <span className="block text-sm font-semibold text-white">
                    {view.hourly
                      ? t('stats.chart.hourly', 'Visitors per hour')
                      : t('stats.chart.daily', 'Visitors per day')}
                  </span>
                  <span className="block text-[11px] text-zinc-500">
                    {view.hourly
                      ? t('stats.chart.hourlyHint', '{{count}} hourly buckets, UTC', { count: view.buckets })
                      : t('stats.chart.dailyHint', 'unique visitors per day')}
                  </span>
                  {/* Average per bucket, never a sum: unique counts overlap. */}
                  <ChartChange now={Math.round(view.avgVisitors)} before={view.prevAvgVisitors == null ? null : Math.round(view.prevAvgVisitors)} format={formatCompact} className="text-[11px]" />
                </div>
                {shownRange !== 'all' ? (
                  <CompareToggle on={compare} onChange={setCompare} disabled={!view.prevVisitors} />
                ) : null}
              </div>

              {view.chart.length === 0 ? (
                <div className="flex items-center justify-center h-44 text-zinc-500 text-sm">
                  {t('stats.chart.empty', 'No data for this window yet')}
                </div>
              ) : (
                <TrendChart
                  height={180}
                  label={view.hourly ? t('stats.chart.hourly', 'Visitors per hour') : t('stats.chart.daily', 'Visitors per day')}
                  format={formatCompact}
                  parts={[t('stats.chart.visitors', 'visitors')]}
                  legend={compare && !!view.prevVisitors}
                  points={view.chart.map((row, i) => ({ tick: row.label, title: view.titles[i] ?? row.label, values: [row.visitors] }))}
                  previous={compare ? view.prevVisitors : null}
                  previousTitles={view.prevTitles}
                />
              )}
              {shownRange !== 'all' && !view.prevVisitors ? (
                <p className="mt-2 text-[11px] text-zinc-500">{t('charts.noPrevious')}</p>
              ) : null}
            </div>
          </>
        )}

        </>}
        {people && <CommunitySection range={shownRange} custom={custom} section={section} />}
        {show('finance') && <FinanceSection range={shownRange === 'custom' ? '30d' : shownRange} />}
        {edge && stats && view && (
          <>
            {show('traffic') && <>
            {/* Where people are, and what they browse with */}
            <div data-kit-flat-skip className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div data-page-bento data-kit-section className="bg-zinc-900 border border-zinc-800 p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Globe className="w-4 h-4 text-zinc-400" />
                  <span className="text-sm font-semibold text-white">
                    {t('stats.countries.title', 'Top countries')}
                  </span>
                  <span className="text-[11px] text-zinc-500 ml-auto">
                    {view.breakdown.days === 1
                      ? t('stats.countries.windowDay', 'last 24 hours')
                      : t('stats.countries.window', 'last {{days}} days', { days: view.breakdown.days })}
                  </span>
                </div>
                <div className="text-white">
                  {view.breakdown.countries.map((c) => (
                    <ShareRow
                      key={c.code}
                      leading={countryFlag(c.code)}
                      label={countryName(c.code)}
                      value={c.requests}
                      max={maxCountry}
                      formatted={formatCompact(c.requests)}
                    />
                  ))}
                </div>
              </div>

              <div data-page-bento data-kit-section className="bg-zinc-900 border border-zinc-800 p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Activity className="w-4 h-4 text-zinc-400" />
                  <span className="text-sm font-semibold text-white">
                    {t('stats.browsers.title', 'Browsers')}
                  </span>
                  <span className="text-[11px] text-zinc-500 ml-auto">
                    {t('stats.browsers.window', 'by page views')}
                  </span>
                </div>
                <div className="text-white">
                  {view.breakdown.browsers.map((b) => (
                    <ShareRow
                      key={b.name}
                      label={b.name}
                      value={b.pageViews}
                      max={maxBrowser}
                      formatted={formatCompact(b.pageViews)}
                    />
                  ))}
                </div>
              </div>
            </div>

            </>}
            {show('infrastructure') && <>
            {/* Edge health */}
            <div data-page-bento data-kit-section className="bg-zinc-900 border border-zinc-800 p-4">
              <div className="flex items-center gap-2 mb-3">
                <ShieldCheck className="w-4 h-4 text-zinc-400" />
                <span className="text-sm font-semibold text-white">
                  {t('stats.edge.title', 'At the edge')}
                </span>
                <span className="text-[11px] text-zinc-500 ml-auto">
                  {view.breakdown.days === 1
                    ? t('stats.edge.windowDay', 'last 24 hours')
                    : t('stats.edge.window', 'last {{days}} days', { days: view.breakdown.days })}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  {
                    label: t('stats.edge.cached', 'Served from cache'),
                    value: cachedPct != null ? `${cachedPct}%` : '—',
                  },
                  {
                    label: t('stats.edge.encrypted', 'Encrypted'),
                    value: formatCompact(view.breakdown.security.encryptedRequests),
                  },
                  {
                    label: t('stats.edge.threats', 'Threats blocked'),
                    value: formatCount(view.breakdown.security.threats),
                  },
                ].map((item) => (
                  <div key={item.label} className="text-center">
                    <div className="text-base font-bold text-white tabular-nums">{item.value}</div>
                    <div className="text-[10px] text-zinc-500 leading-tight mt-0.5">{item.label}</div>
                  </div>
                ))}
              </div>
            </div>

            </>}
            {section === 'methodology' && <>
            <ProvenancePanel stats={stats} />

            {/* Reading the numbers honestly matters as much as publishing them:
                "unique visitors" is an IP count, and the series only starts the
                day dehub.io moved onto Cloudflare. Say both, in the open. */}
            <div data-page-bento data-kit-section className="bg-zinc-900 border border-zinc-800 p-4">
              <div className="text-sm font-semibold text-white mb-2">
                {t('stats.definitions.title', 'What the numbers mean')}
              </div>
              <ul className="space-y-2 text-xs text-zinc-400 leading-relaxed">
                <li>
                  <span className="text-zinc-300">{t('stats.definitions.visitorsTerm', 'Visitors')}</span>:{' '}
                  {plainDefinition(t(
                    'stats.definitions.visitors',
                    'unique IP addresses Cloudflare saw that day. Close to people, but not identical: an office on one connection counts once, and a phone moving between wifi and mobile data counts twice.',
                  ))}
                </li>
                <li>
                  <span className="text-zinc-300">{t('stats.definitions.pageViewsTerm', 'Page views')}</span>:{' '}
                  {plainDefinition(t(
                    'stats.definitions.pageViews',
                    'requests Cloudflare classifies as page loads, rather than images, scripts or API calls.',
                  ))}
                </li>
                <li>
                  <span className="text-zinc-300">{t('stats.definitions.botsTerm', 'Bots are included')}</span>:{' '}
                  {plainDefinition(t(
                    'stats.definitions.bots',
                    'these are raw edge counts, so crawlers, uptime monitors and scripted clients are in them. You can see them yourself in the browser breakdown above, where entries like “Curl” and “Unknown” are automated traffic rather than people. Bots are getting harder to distinguish from human visitors and will soon be indistinguishable in these stats, so there’s little point in trying to filter them out.',
                  ))}
                </li>
                <li>
                  <span className="text-zinc-300">{t('stats.definitions.totalTerm', 'Range totals')}</span>:{' '}
                  {plainDefinition(t(
                    'stats.definitions.total',
                    'page views and requests add up across the range. Visitor counts deliberately are not summed into a headline "total visitors", because someone here on Monday and Tuesday would be counted twice.',
                  ))}
                </li>
                <li>
                  <span className="text-zinc-300">{t('stats.definitions.peakTerm', 'Busiest hour / day')}</span>:{' '}
                  {plainDefinition(t(
                    'stats.definitions.peak',
                    'the highest unique count in any single bucket of the range, for the same reason: it is a figure Cloudflare actually measures, rather than one built by adding counts that overlap.',
                  ))}
                </li>
                <li>
                  <span className="text-zinc-300">{t('stats.definitions.resolutionTerm', 'Hourly stops at 3 days')}</span>:{' '}
                  {plainDefinition(t(
                    'stats.definitions.resolution',
                    'that is Cloudflare\u2019s limit on this plan, not a choice: it refuses any hourly query wider than three days. The 24-hour and 3-day views are hourly; 7 days and longer are daily, and there is no way to draw an hourly all-time chart.',
                  ))}
                </li>
                <li>
                  <span className="text-zinc-300">{t('stats.definitions.breakdownTerm', 'Countries and browsers')}</span>:{' '}
                  {plainDefinition(t(
                    'stats.definitions.breakdown',
                    'these follow the range you pick, but only back {{max}} days, which is as far as the per-day breakdown is kept. On longer ranges the chart covers more time than the country list does.',
                    { max: stats.window.breakdownMaxDays },
                  ))}
                </li>
                {stats.gapFill && (
                  <li>
                    <span className="text-zinc-300">{t('stats.definitions.gapTerm', 'Days since the move')}</span>:{' '}
                    {plainDefinition(t(
                      'stats.definitions.gap',
                      'riftn.com’s own counts are not readable yet, so from {{date}} each day shows the median of the {{days}} days before the move ({{visitors}} visitors, {{pageViews}} page views), or the measured count where that is higher. These days are marked as estimated and switch to real numbers on their own once riftn.com can be read.',
                      {
                        date: stats.gapFill.since,
                        days: stats.gapFill.baselineDays,
                        visitors: formatCount(stats.gapFill.visitors),
                        pageViews: formatCount(stats.gapFill.pageViews),
                      },
                    ))}
                  </li>
                )}
                {stats.zones && stats.zones.length > 1 && (
                  <li>
                    <span className="text-zinc-300">{t('stats.definitions.addressesTerm', 'Both addresses')}</span>:{' '}
                    {plainDefinition(t(
                      'stats.definitions.addresses',
                      'the site moved from {{legacyHost}} to {{canonicalHost}} on 3 November 2026. Cloudflare counts each address separately, so every day here is {{zones}} added together. Someone who arrives on {{legacyHost}} and is passed on to {{canonicalHost}} can be counted on both that day.',
                      {
                        legacyHost: 'dehub.io',
                        canonicalHost: 'riftn.com',
                        zones: stats.zones.filter((z) => z.ok).map((z) => z.name).join(' + '),
                      },
                    ))}
                    {stats.zones.some((z) => !z.ok) && (
                      <> {t('stats.definitions.addressMissing', 'Not readable right now: {{zones}}.', {
                        zones: stats.zones.filter((z) => !z.ok).map((z) => z.name).join(', '),
                      })}</>
                    )}
                  </li>
                )}
                {stats.estimate && (
                  <li>
                    <span className="text-zinc-300">{t('stats.definitions.estimatedTerm', 'Estimated days')}</span>:{' '}
                    {plainDefinition(t(
                      'stats.definitions.estimated',
                      'since {{date}}, dehub.io has been served through a relay server so that networks which cannot reach Cloudflare directly still load the site. Cloudflare then sees most visitors as the relay’s one address, and its unique count collapses. For those days the chart shows measured page views multiplied by the typical visitors-per-page-view ratio of the {{days}} days before ({{ratio}}%). Page views and requests are still measured directly, and Cloudflare’s untouched count is in the raw response linked above.',
                      {
                        date: stats.estimate.since,
                        days: stats.estimate.baselineDays,
                        ratio: (stats.estimate.ratio * 100).toFixed(1),
                      },
                    ))}
                  </li>
                )}
                {stats.window.firstDay && (
                  <li>
                    <span className="text-zinc-300">{t('stats.definitions.startTerm', 'History')}</span>:{' '}
                    {plainDefinition(t(
                      'stats.definitions.start',
                      '"all time" means every day Cloudflare still retains, which today is {{days}} days starting {{date}}, the day dehub.io moved onto Cloudflare. There is no earlier edge data to show, and older days drop off as Cloudflare ages them out.',
                      { date: stats.window.firstDay, days: stats.window.dailyDays },
                    ))}
                  </li>
                )}
              </ul>
            </div>
            </>}
          </>
        )}
      </PageBody>
    </div>
  );
}
