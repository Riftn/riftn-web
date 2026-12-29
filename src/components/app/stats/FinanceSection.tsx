/**
 * Revenue and costs
 * =================
 * The money half of the Stats page: what Riftn takes in — things people buy in
 * the app, and the fee kept on payments between people — against what it
 * spends to run, in USD.
 *
 * It reads in three parts. Today and this month come first, live, each figure
 * with a plain line saying where it comes from. Then a month-by-month chart of
 * revenue against costs, and the range-driven breakdown and ledger. Last, the
 * 2021–2023 years of the original token sit in a History section of their own:
 * those figures are real, but they are not today's business, so none of them
 * is added into the live figures above it.
 *
 * Like the community half it renders nothing when its endpoint is down, and a
 * source the endpoint could not read is named as missing rather than drawn as
 * zero. The definitions card publishes what each line counts and what it
 * leaves out, for the same reason the traffic half publishes its query.
 */

import { namedSources } from './source-names';
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowDownRight, ArrowUpRight, ChevronDown, ListChecks } from "lucide-react";
import Wallet from "@/components/ui/cut-icons/wallet";
import HistoryIcon from "@/components/ui/cut-icons/history";
import { Button } from '@/components/ui/button';


import {
  FINANCE_STATS_ENDPOINT,
  useFinanceStats,
  type FinanceDay,
  type FinanceSource,
  type FinanceStats,
} from '@/hooks/use-finance-stats';
import { GroupHeading, ShareRow } from '@/components/app/stats/StatsPieces';
import { RevenueLedger } from '@/components/app/stats/RevenueLedger';
import { TokenTaxSplit } from '@/components/app/stats/TokenTaxSplit';
import { cn } from '@/lib/utils';

type Range = '24h' | '3d' | '7d' | '30d' | '1y' | 'all';

/** Money is recorded per UTC day, so the two hourly tabs become today and the last three days. */
function windowDays(range: Range): number | null {
  if (range === 'all') return null;
  if (range === '1y') return 365;
  if (range === '30d') return 30;
  if (range === '7d') return 7;
  if (range === '3d') return 3;
  return 1;
}

/**
 * The last day of the original token years. Every day up to it belongs to
 * History; the live figures start the day after.
 */
const HISTORY_END = '2023-12-31';
const HISTORY_LAST_YEAR = HISTORY_END.slice(0, 4);

/** How many months the live chart shows. */
const LIVE_MONTHS = 12;

const REVENUE_GROUPS = ['buys', 'fees', 'tax'] as const;
const COST_GROUPS = ['compute', 'ai_tools', 'infrastructure', 'payments', 'operations'] as const;

/** Sources that only ever describe the original token: History, never live, whatever their date. */
const isHistorySource = (source: FinanceSource) => source.group === 'tax';

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

function formatUsd(n: number): string {
  const abs = Math.abs(n);
  if (abs < 10) return `$${abs.toFixed(2)}`;
  if (abs < 10_000) return `$${Math.round(abs).toLocaleString('en-US')}`;
  if (abs < 1_000_000) return `$${(abs / 1000).toFixed(abs < 100_000 ? 1 : 0)}K`;
  return `$${(abs / 1_000_000).toFixed(1)}M`;
}

/** A total that can dip below zero on a refund day keeps its sign. */
function formatSignedUsd(n: number): string {
  return (n <= -0.005 ? '−' : '') + formatUsd(n);
}

/**
 * Axis ticks: short, so a narrow axis never clips them. Whole dollars under a
 * thousand, then K and M without a trailing ".0", and a sign on refund months
 * that dip below zero.
 */
function formatAxisUsd(n: number): string {
  const abs = Math.abs(n);
  let body: string;
  if (abs >= 1_000_000) body = `$${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  else if (abs >= 1000) body = `$${(abs / 1000).toFixed(abs >= 10_000 ? 0 : 1).replace(/\.0$/, '')}K`;
  else body = Number.isInteger(abs) ? `$${abs}` : formatUsd(abs);
  return n < 0 ? `−${body}` : body;
}

function formatMonth(month: string): string {
  const [year, m] = month.split('-');
  return `${parseInt(m, 10)}/${year.slice(2)}`;
}

/** "December 2026" in the reader's language, falling back to English on a tag the runtime rejects. */
function monthName(month: string, language: string): string {
  const when = new Date(`${month}-01T00:00:00Z`);
  const options: Intl.DateTimeFormatOptions = { month: 'long', year: 'numeric', timeZone: 'UTC' };
  try {
    return when.toLocaleDateString(language || 'en', options);
  } catch {
    return when.toLocaleDateString('en', options);
  }
}

function sumValues(record: Record<string, number>): number {
  let total = 0;
  for (const v of Object.values(record)) total += v;
  return total;
}

/**
 * Revenue over costs. Under one percent is not zero, and rounding it there
 * would say nobody paid for anything. Past ten times over, a percentage stops
 * being readable ("166203%"), so it reads as a multiple instead.
 */
function formatCovered(revenue: number, costs: number): string {
  if (costs <= 0) return '—';
  const pct = (revenue / costs) * 100;
  if (pct > 0 && pct < 1) return '<1%';
  if (pct >= 1000) return `${Math.round(pct / 100).toLocaleString('en-US')}×`;
  return `${Math.round(Math.max(0, pct))}%`;
}

// ---------------------------------------------------------------------------
// Arithmetic
// ---------------------------------------------------------------------------

interface Totals {
  revenue: Map<string, number>;
  costs: Map<string, number>;
  revenueTotal: number;
  costTotal: number;
}

function totalsOf(days: FinanceDay[]): Totals {
  const revenue = new Map<string, number>();
  const costs = new Map<string, number>();
  for (const day of days) {
    for (const [id, v] of Object.entries(day.revenue)) revenue.set(id, (revenue.get(id) ?? 0) + v);
    for (const [id, v] of Object.entries(day.costs)) costs.set(id, (costs.get(id) ?? 0) + v);
  }
  return {
    revenue,
    costs,
    revenueTotal: [...revenue.values()].reduce((a, v) => a + v, 0),
    costTotal: [...costs.values()].reduce((a, v) => a + v, 0),
  };
}

interface MonthRow {
  label: string;
  month: string;
  revenue: number;
  /** Costs read from a bill, an invoice or a usage record. */
  confirmed: number;
  /** Costs that are an estimate, not a bill. */
  estimated: number;
}

function monthsOf(days: FinanceDay[], estimates: Set<string>): MonthRow[] {
  const months = new Map<string, MonthRow>();
  for (const day of days) {
    const key = day.date.slice(0, 7);
    const row = months.get(key) ?? { label: formatMonth(key), month: key, revenue: 0, confirmed: 0, estimated: 0 };
    row.revenue += sumValues(day.revenue);
    for (const [id, v] of Object.entries(day.costs)) {
      if (estimates.has(id)) row.estimated += v;
      else row.confirmed += v;
    }
    months.set(key, row);
  }
  return [...months.values()];
}

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

/** A square of the page's ink at the bar's own strength, so the key matches the bars on every theme. */
function LegendSwatch({ strength, label }: { strength: number; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400">
      <span aria-hidden className="text-white">
        <span className="block h-2 w-2 rounded-[2px] bg-current" style={{ opacity: strength }} />
      </span>
      {label}
    </span>
  );
}

function MonthTooltip({
  active,
  payload,
  revenueLabel,
  costsLabel,
  language,
}: {
  active?: boolean;
  payload?: { payload: MonthRow }[];
  revenueLabel: string;
  costsLabel: string;
  language: string;
}) {
  const { t } = useTranslation();
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div data-glass-tooltip className="rounded-xl px-3 py-2">
      <div className="text-[11px] opacity-80 mb-1">{monthName(row.month, language)}</div>
      <div className="text-xs tabular-nums">
        {formatSignedUsd(row.revenue)} <span className="opacity-80">{revenueLabel}</span>
      </div>
      <div className="text-xs tabular-nums">
        {formatUsd(row.confirmed + row.estimated)} <span className="opacity-80">{costsLabel}</span>
      </div>
      {row.estimated >= 0.005 && (
        <div className="text-[11px] opacity-80 tabular-nums mt-1">
          {t('stats.money.tooltipEstimated', { usd: formatUsd(row.estimated) })}
        </div>
      )}
    </div>
  );
}

/**
 * Revenue against costs, one pair of bars per month. Costs stack what was
 * billed under what was only estimated, so an estimate never passes for a bill.
 */
function MonthlyChart({ title, note, rows }: { title: string; note: string; rows: MonthRow[] }) {
  const { t, i18n } = useTranslation();
  const revenueLabel = t('stats.money.revenue', 'Revenue');
  const costsLabel = t('stats.money.costs', 'Costs');
  const estimatedLabel = t('stats.money.estimatedCosts');
  const hasEstimate = rows.some((row) => row.estimated >= 0.005);

  return (
    <div data-page-bento data-kit-section className="bg-zinc-900 p-4">
      <div className="flex items-baseline justify-between gap-2 mb-3 flex-wrap">
        <span className="text-sm font-semibold text-white">{title}</span>
        <span className="flex items-center gap-3 flex-wrap">
          <LegendSwatch strength={1} label={revenueLabel} />
          <LegendSwatch strength={0.45} label={costsLabel} />
          {hasEstimate && <LegendSwatch strength={0.2} label={estimatedLabel} />}
        </span>
      </div>
      {rows.length === 0 ? (
        <div className="flex items-center justify-center h-44 text-zinc-500 text-sm">
          {t('stats.chart.empty', 'No data for this window yet')}
        </div>
      ) : (
        <div className="text-white">
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={rows} margin={{ top: 4, right: 4, left: 0, bottom: 0 }} barGap={2} barCategoryGap="20%">
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: 'currentColor', opacity: 0.45 }}
                tickLine={false}
                axisLine={false}
                interval="preserveStartEnd"
                minTickGap={8}
              />
              <YAxis
                tick={{ fontSize: 10, fill: 'currentColor', opacity: 0.45 }}
                tickLine={false}
                axisLine={false}
                width={52}
                tickFormatter={(v: number) => formatAxisUsd(v)}
              />
              <Tooltip
                content={<MonthTooltip revenueLabel={revenueLabel} costsLabel={costsLabel} language={i18n.language} />}
                cursor={{ fill: 'currentColor', fillOpacity: 0.06 }}
              />
              <Bar dataKey="revenue" name={revenueLabel} fill="currentColor" radius={[2, 2, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="confirmed" stackId="costs" name={costsLabel} fill="currentColor" fillOpacity={0.45} isAnimationActive={false} />
              <Bar dataKey="estimated" stackId="costs" name={estimatedLabel} fill="currentColor" fillOpacity={0.2} radius={[2, 2, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">{note}</p>
    </div>
  );
}

interface Figure {
  label: string;
  value: string;
  /** Where the number comes from, in plain words. */
  line: string;
  onClick?: () => void;
}

/** A period's headline figures, each with its source line under it. */
function FigureCard({ title, hint, figures }: { title: string; hint: string; figures: Figure[] }) {
  return (
    <div data-page-bento data-kit-section className="min-w-0 bg-zinc-900 p-4">
      <div className="flex items-baseline justify-between gap-2 mb-1 flex-wrap">
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        <span className="text-[11px] text-zinc-500">{hint}</span>
      </div>
      <div className="divide-y divide-[color-mix(in_srgb,currentColor_8%,transparent)]">
        {figures.map((figure) => {
          const body: ReactNode = (
            <>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-xs text-zinc-500">{figure.label}</span>
                <span className="text-xl font-bold text-white tabular-nums">{figure.value}</span>
              </div>
              <p className="mt-0.5 text-[11px] leading-snug text-zinc-500">{figure.line}</p>
            </>
          );
          return figure.onClick ? (
            <button key={figure.label} type="button" onClick={figure.onClick} className="block w-full py-2.5 text-left">
              {body}
            </button>
          ) : (
            <div key={figure.label} className="py-2.5">{body}</div>
          );
        })}
      </div>
    </div>
  );
}

function SourceList({
  title,
  icon: Icon,
  hint,
  groups,
  groupLabels,
  totals,
  sources,
  emptyLabel,
  onSelect,
  selectLabel,
}: {
  title: string;
  icon: typeof Wallet;
  hint: string;
  groups: readonly string[];
  groupLabels: Record<string, string>;
  totals: Map<string, number>;
  sources: FinanceSource[];
  emptyLabel: string;
  quietLabel: string;
  /** Makes each line a button — used to open the revenue ledger on that source. */
  onSelect?: (sourceId: string) => void;
  /** Accessible name for that button, with `{{source}}` for the line's label. */
  selectLabel?: (label: string) => string;
}) {
  const { t } = useTranslation();
  const withValue = sources;
  const max = Math.max(0, ...withValue.map((s) => totals.get(s.id) ?? 0));

  return (
    <div data-page-bento data-kit-section className="bg-zinc-900 p-4">
      <div className="flex items-center gap-2 mb-2">
        <Icon className="w-4 h-4 text-zinc-400" />
        <span className="text-sm font-semibold text-white">{title}</span>
        <span className="text-[11px] text-zinc-500 ml-auto">{hint}</span>
      </div>

      {withValue.length === 0 ? (
        <div className="text-sm text-zinc-500 py-3">{emptyLabel}</div>
      ) : (
        groups.map((group) => {
          const rows = withValue
            .filter((s) => s.group === group)
            .sort((a, b) => (totals.get(b.id) ?? 0) - (totals.get(a.id) ?? 0));
          if (!rows.length) return null;
          return (
            <div key={group} className="mt-1">
              <div className="text-xs text-zinc-500 pt-1">{groupLabels[group] ?? group}</div>
              <div className="text-white">
                {rows.map((s) => {
                  const row = (
                    <ShareRow
                      key={s.id}
                      label={s.label}
                      value={totals.get(s.id) ?? 0}
                      max={max}
                      formatted={s.status !== 'unavailable' ? (s.status === 'partial' ? '~' : '') + formatUsd(totals.get(s.id) ?? 0) : t('stats.money.sourceUnavailable', 'Unavailable')}
                      wrapLabel
                    />
                  );
                  return onSelect ? (
                    <Button
                      key={s.id}
                      type="button"
                      variant="ghost"
                      onClick={() => onSelect(s.id)}
                      aria-label={selectLabel?.(s.label)}
                      className="block h-auto w-full whitespace-normal text-left font-normal -mx-1 px-1 py-0"
                    >
                      {row}
                    </Button>
                  ) : (
                    row
                  );
                })}
              </div>
            </div>
          );
        })
      )}

    </div>
  );
}

/**
 * What every line counts and leaves out. Collapsed by default: it is the
 * evidence for the figures, not the figures, and open it is longer than the
 * rest of the section.
 */
function FinanceDefinitions({ stats }: { stats: FinanceStats }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <div data-page-bento data-kit-section className="bg-zinc-900">
      <Button
        type="button"
        variant="ghost"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="h-auto w-full justify-start gap-3 whitespace-normal px-4 py-3 text-left font-normal"
      >
        <ListChecks className="w-4 h-4 text-zinc-400 shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold text-white">
            {t('stats.money.definitionsTitle', 'What is counted')}
          </div>
          <div className="text-xs text-zinc-500">
            {t('stats.money.definitionsSubtitle', 'Every line, where it is read from, and what is left out')}
          </div>
        </div>
        <ChevronDown className={cn('w-4 h-4 text-zinc-500 transition-transform shrink-0', open && 'rotate-180')} />
      </Button>

      {open && (
        <ul className="px-4 pb-4 pt-3 space-y-2 text-[13px] text-zinc-400 leading-relaxed border-t border-zinc-800">
          {stats.sources.map((s) => (
            <li key={s.id}>
              <span className="text-zinc-300">{s.label.replace(/\$?\bDHB\b/g, t('buyCoins.tokensUnit')).replace(/^./, (c) => c.toUpperCase())}</span>: {s.note.replace(/\$?\bDHB\b/g, t('buyCoins.tokensUnit').toLowerCase())}
            </li>
          ))}
          <li>
            <span className="text-zinc-300">{t('stats.money.conversionTerm', 'Prices')}</span>:{' '}
            {stats.provenance.conversion}{' '}
            {stats.dhb.priceSource === 'market'
              ? t('stats.money.dhbMarket', 'Tokens were ${{price}} at this read.', { price: stats.dhb.priceUsd.toPrecision(3) })
              : t('stats.money.dhbPeg', 'No market price was available at this read, so tokens are at the peg.')}
          </li>
          {stats.provenance.excluded.map((line) => (
            <li key={line}>{line.replace(/\$?\bDHB\b/g, t('buyCoins.tokensUnit').toLowerCase())}</li>
          ))}
          {stats.notes.map((line) => (
            <li key={line}>{line.replace(/\$?\bDHB\b/g, t('buyCoins.tokensUnit').toLowerCase())}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Section
// ---------------------------------------------------------------------------

export function FinanceSection({ range }: { range: Range }) {
  const { t, i18n } = useTranslation();
  const { data: read } = useFinanceStats();
  // The server names its lines in English; packs may carry their own words.
  const stats = useMemo(() => read && { ...read, sources: namedSources(read.sources, t) }, [read, t]);
  const span = windowDays(range);
  const ledgerParams = new URLSearchParams(window.location.search);
  const incomingSource = ledgerParams.get('finance-source');
  const incomingTax = ledgerParams.get('finance-view') === 'tax' || incomingSource === 'bsc_holder_share';
  const [ledgerOpen, setLedgerOpen] = useState(!!incomingSource && !incomingTax);
  const [ledgerSource, setLedgerSource] = useState<string | null>(incomingTax ? null : incomingSource);
  const [taxOpen, setTaxOpen] = useState(!!incomingSource && incomingTax);
  const [taxSource, setTaxSource] = useState<string | null>(incomingTax ? incomingSource : null);

  /** A revenue line opens the ledger on that source, and brings it into view. */
  const showLedger = (sourceId: string) => {
    if (sourceId === 'bsc_holder_share') {
      showTaxLedger(sourceId);
      return;
    }
    setLedgerSource(sourceId);
    setLedgerOpen(true);
    requestAnimationFrame(() =>
      document.getElementById('revenue-ledger')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );
  };

  /** Same for a part of the token-tax split, in its own ledger. */
  const showTaxLedger = (sourceId: string) => {
    setTaxSource(sourceId);
    setTaxOpen(true);
    requestAnimationFrame(() =>
      document.getElementById('tax-ledger')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );
  };

  /** The live days and the history days, split once per read. */
  const split = useMemo(() => {
    if (!stats) return null;
    const historyIds = new Set(stats.sources.filter(isHistorySource).map((s) => s.id));
    const estimates = new Set(stats.sources.filter((s) => s.origin === 'estimate').map((s) => s.id));
    const live: FinanceDay[] = stats.days
      .filter((day) => day.date > HISTORY_END)
      .map((day) => ({
        ...day,
        revenue: Object.fromEntries(Object.entries(day.revenue).filter(([id]) => !historyIds.has(id))),
      }));
    const history = stats.days.filter((day) => day.date <= HISTORY_END);
    const today = stats.fetchedAt.slice(0, 10);
    const month = today.slice(0, 7);
    return {
      live,
      history,
      estimates,
      today: totalsOf(live.filter((day) => day.date === today)),
      month: totalsOf(live.filter((day) => day.date.startsWith(month))),
      monthKey: month,
      liveMonths: monthsOf(live, estimates).slice(-LIVE_MONTHS),
      historyMonths: monthsOf(history, estimates),
      historyTotals: totalsOf(history),
    };
  }, [stats]);

  /** The range tabs drive the breakdown below the chart, over live days only. */
  const view = useMemo(() => {
    if (!split) return null;
    const days = span == null ? split.live : split.live.slice(-span);
    return { ...totalsOf(days), days: days.length, first: days[0]?.date ?? null };
  }, [split, span]);

  if (!stats || !split || !view) return null;

  const historySources = stats.sources.filter(isHistorySource);
  const revenueSources = stats.sources.filter((s) => s.kind === 'revenue' && !isHistorySource(s));
  const costSources: FinanceSource[] = stats.sources.filter((s) => s.kind === 'cost' && (s.id !== 'operations_reinvestment' || view.costs.has(s.id))).map(source => source.id === 'operations_reinvestment' && source.label === 'Estimated operations' ? {
      ...source,
      label: t("copy.f9b6484cf356", { defaultValue: "Estimated operations" }),
      note: source.note,
    } : source);
  const unavailable = stats.sources.filter((s) => s.status === 'unavailable');
  const labelOf = new Map(
    stats.sources.map((s) => [s.id, s.id === 'operations_reinvestment' && s.label === 'Estimated operations'
      ? t("copy.f9b6484cf356", { defaultValue: "Estimated operations" })
      : s.label.replace(/\$?\bDHB\b/g, t('buyCoins.tokensUnit'))] as const),
  );

  const revenueLabel = t('stats.money.revenue', 'Revenue');
  const costsLabel = t('stats.money.costs', 'Costs');
  const coveredLabel = t('stats.money.covered', 'Costs covered');
  const windowHint =
    span === 1
      ? t('stats.money.today', 'today so far, UTC')
      : span == null
        ? view.first
          ? t('stats.money.since', 'since {{date}}', { date: view.first })
          : t('stats.community.allTime', 'All time')
        : t('stats.countries.window', 'last {{days}} days', { days: view.days });

  /** "From Tokens bought by card, AI generations." — the sources behind a total, biggest first. */
  const fromLine = (totals: Map<string, number>) => t('stats.money.fromSources', {
    sources: [...totals.entries()]
      .filter(([, usd]) => Math.abs(usd) >= 0.005)
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => labelOf.get(id) ?? id)
      .join(', '),
  });
  const hasEstimate = (totals: Map<string, number>) =>
    [...totals.entries()].some(([id, usd]) => split.estimates.has(id) && usd >= 0.005);

  /** Revenue, costs and coverage for one live period, each with its source line. */
  const liveFigures = (totals: Totals): Figure[] => [
    {
      label: revenueLabel,
      value: formatSignedUsd(totals.revenueTotal),
      line: Math.abs(totals.revenueTotal) >= 0.005 ? fromLine(totals.revenue) : t('stats.money.noRevenueYet'),
    },
    {
      label: costsLabel,
      value: formatUsd(totals.costTotal),
      line: totals.costTotal >= 0.005
        ? fromLine(totals.costs) + (hasEstimate(totals.costs) ? ' ' + t('stats.money.includesEstimates') : '')
        : t('stats.money.noCostsYet'),
    },
    {
      label: coveredLabel,
      value: formatCovered(totals.revenueTotal, totals.costTotal),
      line: t('stats.money.coveredLine'),
    },
  ];

  const historyFrom = split.history[0]?.date.slice(0, 4) ?? HISTORY_LAST_YEAR;
  const historyYears = { from: historyFrom, to: HISTORY_LAST_YEAR };
  const showHistory = split.history.length > 0 || !!stats.taxSplit;

  const groupLabels: Record<string, string> = {
    buys: t('stats.money.group.buys', 'In-app buys'),
    fees: t('stats.money.group.fees', 'Fees'),
    tax: t('stats.money.group.tax', 'Revenue'),
    compute: t('stats.money.group.compute', 'AI compute'),
    ai_tools: t('stats.money.group.aiTools', 'AI tools'),
    infrastructure: t('stats.money.group.infrastructure', 'Droplet'),
    payments: t('stats.money.group.payments', 'Payment fees'),
    operations: t("copy.358cc201f87d", { defaultValue: "Operations" }),
  };

  return (
    <>
      <GroupHeading
        icon={Wallet}
        title={t('stats.money.title', 'Revenue & costs')}
        href={FINANCE_STATS_ENDPOINT}
        hrefLabel="/finance-stats"
      />

      {/* Today and this month: live figures only, never the 2021–2023 history. */}
      <div data-kit-flat-skip className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <FigureCard
          title={t('stats.money.todayTitle')}
          hint={t('stats.money.today', 'today so far, UTC')}
          figures={liveFigures(split.today)}
        />
        <FigureCard
          title={t('stats.money.monthTitle')}
          hint={t('stats.money.monthHint', { month: monthName(split.monthKey, i18n.language) })}
          figures={liveFigures(split.month)}
        />
      </div>

      <MonthlyChart
        title={t('stats.money.monthlyTitle')}
        note={t('stats.money.monthlyNote', { months: split.liveMonths.length, to: HISTORY_LAST_YEAR })}
        rows={split.liveMonths}
      />

      <div data-kit-flat-skip className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <SourceList
          title={t('stats.money.inTitle', 'Where the money comes from')}
          icon={ArrowUpRight}
          hint={windowHint}
          groups={REVENUE_GROUPS}
          groupLabels={groupLabels}
          totals={view.revenue}
          sources={revenueSources}
          emptyLabel={t('stats.money.inEmpty', 'No revenue in this window yet')}
          quietLabel={t('stats.money.inQuiet', 'Tracked, nothing yet in this window:')}
          onSelect={showLedger}
          selectLabel={(label) => t('stats.ledger.open', 'See every {{source}} entry', { source: label })}
        />
        <SourceList
          title={t('stats.money.outTitle', 'Where it goes')}
          icon={ArrowDownRight}
          hint={windowHint}
          groups={COST_GROUPS}
          groupLabels={groupLabels}
          totals={view.costs}
          sources={costSources}
          emptyLabel={t('stats.money.outEmpty', 'No costs in this window yet')}
          quietLabel={t('stats.money.outQuiet', 'Tracked, nothing yet in this window:')}
        />
      </div>

      {/* A source that could not be read is named up front, beside the
          numbers it is missing from — not only inside the collapsed list. */}
      {unavailable.length > 0 && (
        <p className="px-4 text-[11px] leading-relaxed text-zinc-500">
          {t('stats.money.unavailable', '{{sources}} could not be reached, so they are left out of every total above rather than guessed.', {
            sources: unavailable.map((s) => s.label).join(', '),
          })}
        </p>
      )}

      <RevenueLedger
        windowDays={span}
        open={ledgerOpen}
        onOpenChange={setLedgerOpen}
        source={ledgerSource}
        onSourceChange={setLedgerSource}
      />

      {/* History: the original token years, closed and kept apart. Nothing
          here is added into today, this month or the chart above. */}
      {showHistory && (
        <>
          <GroupHeading icon={HistoryIcon} title={t('stats.money.historyTitle', historyYears)} />
          <p className="px-1 text-[13px] leading-relaxed text-zinc-400">{t('stats.money.historyIntro')}</p>

          {split.history.length > 0 && (
            <FigureCard
              title={t('stats.money.historyTotals')}
              hint={t('stats.money.historyRange', historyYears)}
              figures={[
                {
                  label: revenueLabel,
                  value: formatSignedUsd(split.historyTotals.revenueTotal),
                  line: fromLine(split.historyTotals.revenue),
                },
                {
                  label: costsLabel,
                  value: formatUsd(split.historyTotals.costTotal),
                  line: fromLine(split.historyTotals.costs) + (hasEstimate(split.historyTotals.costs) ? ' ' + t('stats.money.includesEstimates') : ''),
                },
                ...(stats.taxSplit ? [{
                  label: t('stats.money.profitShared', 'Net profit shared'),
                  value: formatUsd(stats.taxSplit.shared.usd),
                  line: t('stats.money.profitSharedHint', '{{usd}} paid to holders and stakers · {{from}}–{{to}}', { usd: formatUsd(stats.taxSplit.shared.usd), from: stats.taxSplit.period.from.slice(0, 4), to: stats.taxSplit.period.to.slice(0, 4) }),
                  onClick: () => showTaxLedger('bsc_holder_share'),
                }] : []),
              ]}
            />
          )}

          {split.history.length > 0 && (
            <MonthlyChart
              title={t('stats.money.historyChart', historyYears)}
              note={t('stats.money.historyNote')}
              rows={split.historyMonths}
            />
          )}

          {stats.taxSplit && (
            <>
              <TokenTaxSplit split={stats.taxSplit} onOpen={showTaxLedger} />
              <RevenueLedger
                kind="tax"
                windowDays={null}
                open={taxOpen}
                onOpenChange={setTaxOpen}
                source={taxSource}
                onSourceChange={setTaxSource}
              />
            </>
          )}
        </>
      )}

      <FinanceDefinitions stats={{ ...stats, sources: [...revenueSources, ...historySources, ...costSources] }} />
    </>
  );
}
