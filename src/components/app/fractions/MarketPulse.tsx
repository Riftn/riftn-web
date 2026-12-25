/**
 * The Activity tab's numbers: six plain questions about real fraction sales
 * (see lib/market-pulse), for a period you pick, with the change against the
 * period just before. Every card opens a one-line explanation, so nobody has
 * to guess what a number means.
 */
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowDownRight, ArrowUpRight, Info } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { formatCount } from '@/lib/format-count';
import {
  PULSE_PERIODS, marketPulse, type PulseKey, type PulseListing, type PulsePeriod, type PulseTrade,
} from '@/lib/market-pulse';

function useMarketPulseData() {
  return useQuery({
    queryKey: ['market-pulse'],
    queryFn: async () => {
      const [trades, listings] = await Promise.all([
        supabase
          .from('fraction_trades')
          .select('token_id,seller_address,buyer_address,quantity,price_per_fraction,status,created_at,listing_id')
          .eq('status', 'settled')
          .order('created_at', { ascending: false })
          .limit(5000),
        supabase
          .from('fraction_listings')
          .select('id,token_id,seller_address,creator_address,quantity,filled_quantity,updated_at')
          .limit(5000),
      ]);
      if (trades.error) throw trades.error;
      if (listings.error) throw listings.error;
      return { trades: (trades.data || []) as PulseTrade[], listings: (listings.data || []) as PulseListing[] };
    },
    staleTime: 60_000,
  });
}

export function MarketPulse() {
  const { t } = useTranslation();
  const [period, setPeriod] = useState<PulsePeriod>('7d');
  const [open, setOpen] = useState<PulseKey | null>(null);
  const { data, isLoading } = useMarketPulseData();
  const stats = useMemo(
    () => (data ? marketPulse(data.trades, data.listings, period) : null),
    [data, period],
  );
  // The six tiles sit on top of the feed: hold their space while they load.
  if (!stats) return isLoading ? (
    <div className="space-y-2.5" aria-hidden="true">
      <div className="theme-skeleton h-7 w-64 max-w-full rounded-full" />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {PULSE_PERIODS.map((p) => <div key={p} className="theme-skeleton h-[73px] rounded-xl" />)}
      </div>
    </div>
  ) : null;

  return (
    <section className="space-y-2.5" data-market-pulse>
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar" role="tablist">
        {PULSE_PERIODS.map((p) => (
          <button
            key={p}
            type="button"
            role="tab"
            aria-selected={p === period}
            onClick={() => setPeriod(p)}
            className={cn(
              'h-7 shrink-0 rounded-full px-3 text-xs font-medium transition-colors',
              p === period ? 'bg-white text-black' : 'bg-white/[0.06] text-white/60 hover:text-white',
            )}
          >
            {t(`fractions.pulse.period_${p}`)}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {stats.map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => setOpen(open === s.key ? null : s.key)}
            aria-expanded={open === s.key}
            aria-label={`${t(`fractions.pulse.${s.key}`)}: ${s.value}. ${t('fractions.pulse.info')}`}
            className={cn(
              'rounded-xl border bg-white/5 p-3 text-left transition-colors',
              open === s.key ? 'border-white/30' : 'border-white/10 hover:border-white/20',
            )}
          >
            <span className="flex items-center justify-between gap-2">
              <span className="text-[10px] uppercase tracking-wide text-white/40 truncate">{t(`fractions.pulse.${s.key}`)}</span>
              <Info className="h-3 w-3 shrink-0 text-white/30" aria-hidden />
            </span>
            <span className="mt-1 flex items-baseline gap-2">
              <span className="text-lg font-semibold text-white tabular-nums">{formatCount(s.value)}</span>
              {s.change?.kind === 'new' ? (
                <span className="text-[10px] font-medium text-white/50">{t('fractions.pulse.new')}</span>
              ) : s.change && s.change.kind !== 'same' ? (
                <span className={cn('flex items-center text-[11px] font-medium tabular-nums', s.change.kind === 'up' ? 'text-emerald-400' : 'text-red-400')}>
                  {s.change.kind === 'up' ? <ArrowUpRight className="h-3 w-3" aria-hidden /> : <ArrowDownRight className="h-3 w-3" aria-hidden />}
                  {s.change.pct}%
                </span>
              ) : null}
            </span>
          </button>
        ))}
      </div>

      {open ? (
        <p className="rounded-xl bg-white/[0.04] px-3 py-2.5 text-xs leading-relaxed text-white/70" role="note">
          {t(`fractions.pulse.${open}Info`)} {period !== 'all' ? t('fractions.pulse.compare') : null}
        </p>
      ) : null}
    </section>
  );
}
