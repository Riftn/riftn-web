/**
 * Post Info > Earnings for the creator: what the post earned, where it came
 * from, what went to Riftn and to fraction holders, what they kept, and the
 * latest money moves. Amounts are exact token figures; only people counts
 * are shortened.
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatPostDate } from '@/i18n/post-timestamp';
import type { PostEarnings, PostEarningsMove } from '@/lib/api/dehub/post-stats';
import { TokenAmount } from '@/components/app/DhbAmount';
import { cn } from '@/lib/utils';
import { StatTile, StatsSection, fmt } from './stats-parts';
import { personName } from '@/lib/person-name';

export type EarningsRange = '7' | '30' | '90' | 'all';

/** Exact token figure, at most 2 decimals. */
export const fmtTokens = (n: number) => (Number.isFinite(n) ? n : 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

const sum = (list: number[] | undefined, range: EarningsRange) => {
  const values = list ?? [];
  return (range === 'all' ? values : values.slice(-Number(range))).reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);
};

/** Totals for the picked range: the per-day series for 7 / 30 days, the all-time totals otherwise. */
export function earningsForRange(e: PostEarnings, range: EarningsRange) {
  if (range === 'all') return e.totals;
  const tips = sum(e.daily.tips, range);
  const ppv = sum(e.daily.ppv, range);
  const ads = sum(e.daily.ads, range);
  const fractionSales = sum(e.daily.fractionSales, range);
  const fees = sum(e.daily.fees, range);
  const holders = sum(e.daily.holders, range);
  const gross = tips + ppv + ads + fractionSales;
  return { tips, ppv, ads, fractionSales, gross, fees, holders, net: gross - fees - holders };
}

/** Solid fill faded with opacity, so light themes (which repaint bg-white as ink) keep the steps. */
const SHADES = ['bg-white', 'bg-white opacity-65', 'bg-white opacity-40', 'bg-white opacity-25'];

function MoveRow({ move }: { move: PostEarningsMove }) {
  const { t, i18n } = useTranslation();
  const name = personName(move);
  const what = (() => {
    switch (move.kind) {
      case 'tip': return t('postStats.moveTip', { defaultValue: '{{name}} tipped', name });
      case 'ppv': return t('postStats.movePpv', { defaultValue: '{{name}} unlocked it', name });
      case 'fraction_sale': return t('postStats.moveFractionSale', { defaultValue: 'Fractions sold to {{name}}', name });
      case 'ad': return t('postStats.moveAd', 'Ad earnings');
      case 'holders': return t('postStats.moveHolders', { defaultValue: 'Paid to {{n}} holders', n: fmt(move.holders ?? 1) });
      default: return '';
    }
  })();
  const out = move.amount < 0;
  return (
    <li className="flex items-center justify-between gap-3 py-2.5 border-t border-white/10 first:border-t-0 first:pt-0 text-sm">
      <span className="min-w-0 truncate text-white">
        {what}
        <span className="text-white/50"> · {formatPostDate(new Date(move.at), i18n.language, { day: 'numeric', month: 'short' })}</span>
      </span>
      <span className={cn('shrink-0 font-semibold tabular-nums', out ? 'text-white/70' : 'text-white')}>
        {out ? '−' : '+'}{fmtTokens(Math.abs(move.amount))}
      </span>
    </li>
  );
}

export function EarningsDashboard({ earnings, range, people }: { earnings: PostEarnings; range: EarningsRange; people: number }) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  const totals = earningsForRange(earnings, range);
  const postEarnings = totals.tips + totals.ppv + totals.ads;
  const perFraction = earnings.supply > 0 ? postEarnings / earnings.supply : 0;
  const payPct = people > 0 ? Math.min(100, (earnings.payers / people) * 100) : 0;
  const sources = [
    { key: 'tips', label: t('postStats.srcTips', 'Tips'), value: totals.tips },
    { key: 'ppv', label: t('postStats.srcPpv', 'Pay-per-view'), value: totals.ppv },
    { key: 'fractionSales', label: t('postStats.srcFractionSales', 'Fraction sales'), value: totals.fractionSales },
    { key: 'ads', label: t('postStats.srcAds', 'Ads'), value: totals.ads },
  ];
  const since = range === 'all' ? 0 : Date.now() - Number(range) * 86_400_000;
  const moves = earnings.moves.filter((m) => new Date(m.at).getTime() >= since);
  const shown = all ? moves : moves.slice(0, 5);
  const title = range === 'all'
    ? t('postStats.rangeTitleAll', 'Since it was posted')
    : t('postStats.rangeTitleDays', { defaultValue: 'Last {{n}} days', n: range });
  const coin = 'h-4 w-4';

  return (
    <div className="space-y-6" data-post-earnings>
      <StatsSection title={title} aside={t('postStats.rangeTotals', 'totals')}>
        <div className="grid grid-cols-2 gap-2">
          <StatTile
            label={t('postStats.earnTotal', 'Total earned')}
            value={<TokenAmount amount={fmtTokens(totals.gross)} coinClassName={coin} className="flex-wrap" />}
            sub={t('postStats.earnTotalSub', 'all sources')}
          />
          <StatTile
            label={t('postStats.earnNet', 'Net to you')}
            value={<TokenAmount amount={fmtTokens(totals.net)} coinClassName={coin} className="flex-wrap" />}
            sub={t('postStats.earnNetSub', 'after fees + holders')}
          />
          <StatTile
            label={t('postStats.earnPerFraction', 'Per fraction')}
            value={<TokenAmount amount={fmtTokens(perFraction)} coinClassName={coin} className="flex-wrap" />}
            sub={t('postStats.earnPerFractionSub', { defaultValue: 'each, {{n}} fractions', n: fmt(earnings.supply) })}
          />
          <StatTile
            label={t('postStats.earnSupporters', 'Supporters')}
            value={t('postStats.earnSupportersValue', { defaultValue: '{{n}} of {{people}}', n: fmt(earnings.payers), people: fmt(people) })}
            sub={t('postStats.earnSupportersSub', { defaultValue: '{{pct}}% of people paid', pct: payPct > 0 && payPct < 0.1 ? '<0.1' : payPct.toFixed(1).replace(/\.0$/, '') })}
          />
        </div>
      </StatsSection>

      <StatsSection title={t('postStats.earnSources', 'Where it came from')}>
        {totals.gross > 0 ? (
          <div className="h-2 rounded-full overflow-hidden flex gap-0.5 mb-3 bg-white/10">
            {sources.map((s, i) => (s.value > 0 ? (
              <div key={s.key} data-mark={i} className={cn('h-full', SHADES[i])} style={{ width: `${(s.value / totals.gross) * 100}%` }} />
            ) : null))}
          </div>
        ) : null}
        <ul className="flex flex-col gap-2.5 text-sm">
          {sources.map((s, i) => (
            <li key={s.key} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-white min-w-0">
                <i data-mark={i} className={cn('block w-2 h-2 rounded-full shrink-0', SHADES[i])} />
                <span className="truncate">{s.label}</span>
              </span>
              <span className="font-semibold text-white tabular-nums">{fmtTokens(s.value)}</span>
            </li>
          ))}
          <li className="flex items-center justify-between gap-3 border-t border-white/10 pt-2.5 text-white/70">
            <span>{t('postStats.earnFee', 'Riftn fee')}</span>
            <span className="tabular-nums">−{fmtTokens(totals.fees)}</span>
          </li>
          <li className="flex items-center justify-between gap-3 text-white/70">
            <span>{t('postStats.earnHolders', 'Paid to fraction holders')}</span>
            <span className="tabular-nums">−{fmtTokens(totals.holders)}</span>
          </li>
          <li className="flex items-center justify-between gap-3 font-semibold text-white">
            <span>{t('postStats.earnNet', 'Net to you')}</span>
            <TokenAmount amount={fmtTokens(totals.net)} coinClassName={coin} className="tabular-nums" />
          </li>
        </ul>
      </StatsSection>

      <StatsSection
        title={t('postStats.earnMoves', 'Latest money moves')}
        aside={moves.length > 5 ? (
          <button type="button" onClick={() => setAll((v) => !v)} className="text-xs text-white/60 [@media(hover:hover)]:hover:text-white">
            {all ? t('postStats.earnSeeLess', 'See less') : t('postStats.earnSeeAll', 'See all')}
          </button>
        ) : undefined}
      >
        {shown.length ? (
          <ul className="flex flex-col">{shown.map((m, i) => <MoveRow key={`${m.at}-${i}`} move={m} />)}</ul>
        ) : (
          <p className="text-xs text-white/50">{t('postStats.earnNoMoves', 'No money moves in this range yet.')}</p>
        )}
      </StatsSection>
    </div>
  );
}

export default EarningsDashboard;
